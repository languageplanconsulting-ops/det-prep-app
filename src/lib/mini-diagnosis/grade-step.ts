import "server-only";

import { diffDictationChars, dictationScoreFromDiff } from "@/lib/dictation-diff";
import { gradeFitbBlank, normalizeFitbCompare } from "@/lib/fitb-scoring";
import { generatePhotoSpeakReportWithGemini } from "@/lib/gemini-photo-speak";
import { resolveGeminiTextModel } from "@/lib/gemini-model-resolve";
import { generateSpeakingReportWithGemini } from "@/lib/gemini-speaking";
import { resolveGradingKeysFromRequest } from "@/lib/grading-request-keys";
import { miniDiagnosisLevelLabel, scoreMiniDiagnosisBuckets } from "@/lib/mini-diagnosis/score-buckets";
import type { FitbMissingWord } from "@/types/fitb";

/**
 * Per-step grading for the mini diagnosis, shared by the live test
 * (session/[id]/submit-step) and the one-step redo on the results page.
 */

/** Mini diagnosis leans on grammar + vocabulary; coherence/task are lenient and inflated scores. */
const MINI_DIAGNOSIS_SPEAKING_WEIGHTS = {
  grammar: 0.45,
  vocabulary: 0.4,
  coherence: 0.08,
  taskRelevancy: 0.07,
} as const;

const GRADING_MODEL_FALLBACKS = [
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
  "gpt-4o-mini",
  "claude-haiku-4-5",
] as const;

function normalize160(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(160, Math.round(v)));
}

function normalizeText(v: unknown): string {
  return String(v ?? "").trim().toLowerCase();
}

function normalizeDictationText(v: unknown): string {
  return String(v ?? "")
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9,\s]+/g, " ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

function fitbScore(answer: unknown, correct: unknown, content?: Record<string, unknown> | null): number {
  const answerObj = (answer && typeof answer === "object" ? answer : null) as
    | { answer?: unknown; answers?: unknown[] }
    | null;
  const nested = (answerObj?.answer && typeof answerObj.answer === "object"
    ? (answerObj.answer as { answers?: unknown[] })
    : null);
  const typedList = (
    Array.isArray(answerObj?.answers)
      ? answerObj?.answers
      : Array.isArray(nested?.answers)
        ? nested?.answers
        : []
  ).map((x) => String(x ?? "").trim());

  const missingWords = Array.isArray(content?.missingWords)
    ? (content?.missingWords.filter(
        (m): m is FitbMissingWord =>
          !!m &&
          typeof m === "object" &&
          typeof (m as { correctWord?: unknown }).correctWord === "string",
      ) as FitbMissingWord[])
    : [];

  if (missingWords.length > 0 && typedList.length > 0) {
    const scores = missingWords.map((mw, idx): number => {
      const typed = typedList[idx] ?? "";
      const g = gradeFitbBlank(mw, typed);
      return g === "exact" ? 1 : g === "close" ? 0.5 : 0;
    });
    const ratio = scores.reduce<number>((sum, item) => sum + item, 0) / missingWords.length;
    return normalize160(ratio * 160);
  }

  const actual = normalizeText((answer as { answer?: unknown })?.answer ?? answer);
  const expected = normalizeText((correct as { answer?: unknown })?.answer ?? correct);
  if (actual && expected && actual === expected) return 160;

  if (typedList.length > 0 && Array.isArray((correct as { answers?: unknown[] })?.answers)) {
    const expectedList = ((correct as { answers?: unknown[] }).answers ?? []).map((x) =>
      normalizeFitbCompare(String(x ?? "")),
    );
    const matched = typedList.reduce((acc, typed, idx) => {
      return acc + (normalizeFitbCompare(typed) === (expectedList[idx] ?? "") ? 1 : 0);
    }, 0);
    return expectedList.length > 0 ? normalize160((matched / expectedList.length) * 160) : 0;
  }
  return 0;
}

/**
 * Canonicalize a word for spelling-tolerant comparison: lowercase, strip
 * non-alphanumerics, then fold British -ise/-isa/-yse into American -ize/-iza/
 * -yze so "authorised" === "authorized", "organisation" === "organization", etc.
 * Applied symmetrically to both sides, so it only ever ADDS tolerance.
 */
function canonSpelling(w: string): string {
  return String(w ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/ise/g, "ize")
    .replace(/isa/g, "iza")
    .replace(/yse/g, "yze");
}

export function heuristicScore(taskType: string, answer: unknown, correct: unknown, content?: Record<string, unknown> | null): number {
  if (taskType === "dictation") {
    const actualRaw = (answer as { answer?: unknown })?.answer ?? answer;
    const expectedRaw =
      (correct as { answer?: unknown })?.answer ??
      (content as { reference_sentence?: unknown } | null)?.reference_sentence ??
      correct;
    const normalizedActual = normalizeDictationText(actualRaw);
    const normalizedExpected = normalizeDictationText(expectedRaw);
    if (normalizedActual && normalizedExpected && normalizedActual === normalizedExpected) {
      return 160;
    }
    // Same alignment as dictation practice and the mock test (dictation-diff.ts).
    // The old word-by-POSITION match pushed every later word out of place after
    // one skipped word: a learner who missed "While the committee acknowledged
    // the" but typed "…long term benefit. it remain deeply concern." scored 0/160.
    const { correctChars, totalChars } = diffDictationChars(String(expectedRaw ?? ""), String(actualRaw ?? ""));
    return normalize160(dictationScoreFromDiff(correctChars, totalChars, 160));
  }
  if (taskType === "fill_in_blanks") {
    return fitbScore(answer, correct, content);
  }
  if (taskType === "interactive_listening") {
    const selectedAnswers = Array.isArray((answer as { selected_answers?: unknown[] })?.selected_answers)
      ? ((answer as { selected_answers?: unknown[] }).selected_answers ?? []).map((value) => String(value ?? ""))
      : [];
    const correctAnswers = Array.isArray((answer as { correct_answers?: unknown[] })?.correct_answers)
      ? ((answer as { correct_answers?: unknown[] }).correct_answers ?? []).map((value) => String(value ?? ""))
      : [];
    if (selectedAnswers.length > 0 && correctAnswers.length > 0) {
      const totalQuestions = Math.min(selectedAnswers.length, correctAnswers.length);
      const correctCount = selectedAnswers.reduce((count, selected, idx) => {
        // Spelling-tolerant compare so British/American variants (e.g.
        // authorised/authorized, organise/organize) both count as correct.
        return count + (canonSpelling(selected) === canonSpelling(correctAnswers[idx] ?? "") ? 1 : 0);
      }, 0);
      return normalize160((correctCount / totalQuestions) * 160);
    }
    const score = Number((answer as { averageScore0To100?: unknown })?.averageScore0To100);
    return Number.isFinite(score) ? normalize160((score / 100) * 160) : 0;
  }
  if (taskType === "vocabulary_reading") {
    const score = Number((answer as { averageScore0To100?: unknown })?.averageScore0To100);
    return Number.isFinite(score) ? normalize160((score / 100) * 160) : 0;
  }
  if (taskType === "real_english_word") {
    const score160 = Number((answer as { score160?: unknown })?.score160);
    return Number.isFinite(score160) ? normalize160(score160) : 0;
  }
  const text = String((answer as { text?: unknown })?.text ?? answer ?? "").trim();
  return text.length >= 20 ? 120 : text.length >= 5 ? 80 : 0;
}

async function runWithFallback<T>(req: Request, runner: (model: string, keys: ReturnType<typeof resolveGradingKeysFromRequest>) => Promise<T>) {
  const preferred = await resolveGeminiTextModel();
  const modelChain = [preferred, ...GRADING_MODEL_FALLBACKS].filter((m, i, arr) => m && arr.indexOf(m) === i);
  const keys = resolveGradingKeysFromRequest(req, preferred);
  let lastError: unknown = null;
  for (const model of modelChain) {
    try {
      return await runner(model, keys);
    } catch (error) {
      lastError = error;
      console.warn("[mini-diagnosis-submit-step] fallback model failed", model, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("All grading fallback models failed.");
}

export async function scoreMiniDiagnosisAnswer({
  req,
  taskType,
  answer,
  correct,
  step,
}: {
  req: Request;
  taskType: string;
  answer: unknown;
  correct: unknown;
  step: { step_index: number; content?: Record<string, unknown> | null };
}): Promise<{ score: number; review?: Record<string, unknown> | null }> {
  const content = (step.content ?? {}) as Record<string, unknown>;

  if (
    taskType === "dictation" ||
    taskType === "fill_in_blanks" ||
    taskType === "vocabulary_reading" ||
    taskType === "interactive_listening" ||
    taskType === "real_english_word"
  ) {
    return { score: heuristicScore(taskType, answer, correct, content), review: null };
  }

  const attemptId = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `mini-diagnosis-${Date.now()}-${step.step_index}`;

  // AI-graded steps must never fall back to a made-up score: if every grading
  // model fails this throws, the step is NOT recorded, and the caller returns 503
  // so the learner can resubmit instead of getting a free score.
  {
    if (taskType === "write_about_photo") {
      const transcript = String((answer as { text?: unknown })?.text ?? answer ?? "");
      const imageUrl = String(content.image_url ?? "");
      const result = await runWithFallback(req, (model, keys) =>
        generatePhotoSpeakReportWithGemini({
          apiKey: keys.geminiApiKey,
          anthropicApiKey: keys.anthropicApiKey,
          openAiApiKey: keys.openAiApiKey,
          model,
          attemptId,
          itemId: `mini-diagnosis-step-${step.step_index}`,
          titleEn: String(content.title_en ?? content.titleEn ?? "Mini diagnosis write about photo"),
          titleTh: String(content.title_th ?? content.titleTh ?? "มินิไดแอกโนซิสเขียนจากภาพ"),
          promptEn: String(content.instruction ?? content.prompt_en ?? "Describe the image."),
          promptTh: String(content.instruction_th ?? content.prompt_th ?? "อธิบายภาพ"),
          imageUrl: imageUrl || "https://example.com/mini-diagnosis-photo.jpg",
          taskKeywords: [],
          prepMinutes: 0,
          transcript,
          originHub: "write-about-photo",
        }),
      );
      return {
        score: normalize160(result.report.score160),
        review: {
          score160: result.report.score160,
          improvementPoints: (result.report.improvementPoints ?? []).slice(0, 5),
          summaryTh: result.report.taskRelevancy?.summary?.th ?? "",
          summaryEn: result.report.taskRelevancy?.summary?.en ?? "",
        },
      };
    }

    if (taskType === "read_then_speak") {
      const transcript = String((answer as { text?: unknown })?.text ?? answer ?? "");
      const result = await runWithFallback(req, (model, keys) =>
        generateSpeakingReportWithGemini({
          apiKey: keys.geminiApiKey,
          anthropicApiKey: keys.anthropicApiKey,
          openAiApiKey: keys.openAiApiKey,
          model,
          attemptId,
          topicId: `mini-diagnosis-step-${step.step_index}`,
          topicTitleEn: String(content.title_en ?? content.titleEn ?? "Mini diagnosis read then speak"),
          topicTitleTh: String(content.title_th ?? content.titleTh ?? "มินิไดแอกโนซิสอ่านแล้วพูด"),
          questionId: `mini-diagnosis-step-${step.step_index}-q`,
          questionPromptEn: String(content.prompt_en ?? content.instruction ?? "Respond naturally."),
          questionPromptTh: String(content.prompt_th ?? content.instruction_th ?? "ตอบอย่างเป็นธรรมชาติ"),
          prepMinutes: 0,
          transcript,
          punctuateBeforeScoring: true,
          spokenFillerLenient: true,
          weights: MINI_DIAGNOSIS_SPEAKING_WEIGHTS,
        }),
      );
      return {
        score: normalize160(result.report.score160),
        review: {
          score160: result.report.score160,
          punctuatedTranscript: result.report.punctuatedTranscript ?? transcript,
          improvementPoints: (result.report.improvementPoints ?? []).slice(0, 5),
          summaryTh: result.report.taskRelevancy?.summary?.th ?? "",
          summaryEn: result.report.taskRelevancy?.summary?.en ?? "",
        },
      };
    }
  }

  return { score: heuristicScore(taskType, answer, correct, content), review: null };
}

/** Turns the 9 scored responses into the stored result columns. */
export function buildMiniDiagnosisResultFields(responses: Array<{ step_index: number; task_type: string; score: number }>) {
  const scores = scoreMiniDiagnosisBuckets(responses);
  const skillEntries = [
    { key: "reading", score: scores.reading },
    { key: "listening", score: scores.listening },
    { key: "speaking", score: scores.speaking },
    { key: "writing", score: scores.writing },
  ].sort((a, b) => b.score - a.score);
  return {
    actual_total: scores.total,
    actual_listening: scores.listening,
    actual_speaking: scores.speaking,
    actual_reading: scores.reading,
    actual_writing: scores.writing,
    level_label: miniDiagnosisLevelLabel(scores.total),
    strengths: skillEntries.slice(0, 2),
    weaknesses: skillEntries.slice(-2).reverse(),
    scoreBreakdown: scores.breakdown,
  };
}
