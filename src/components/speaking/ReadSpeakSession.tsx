"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ClassVocabPanel } from "@/components/class-vocab/ClassVocabPanel";
import { SpeakingHintPanel } from "@/components/speaking/SpeakingHintPanel";
import {
  SpeakingNotesCard,
  SpeakingNotesEditor,
  useSpeakingPatternNotes,
} from "@/components/speaking/SpeakingPatternNotes";
import { TeacherSamplePlayer } from "@/components/speaking-samples/TeacherSamplePlayer";
import { StickyExamCTA } from "@/components/practice/StickyExamCTA";
import { SpeechPunctuationNote } from "@/components/speaking/SpeechPunctuationNote";
import { StudySessionBoundary } from "@/components/practice/StudySessionBoundary";
import { PersistentWeaknessModal } from "@/components/practice/PersistentWeaknessModal";
import { useEffectiveTier } from "@/hooks/useEffectiveTier";
import { useSpeechCapture } from "@/hooks/useSpeechCapture";
import { VipAiFeedbackQuotaBanner } from "@/components/vip/VipAiFeedbackQuotaBanner";
import { useVipAiFeedbackGate } from "@/hooks/useVipAiFeedbackGate";
import { GradingProgressLoader } from "@/components/ui/GradingProgressLoader";
import {
  GRADING_PENDING_TH,
  readGradingSubmitResponse,
  waitForGradingJob,
} from "@/lib/grading-wait";
import { pullContentBankSnapshotFromSupabase } from "@/lib/content-bank-sync";
import { stashReportForNavigation } from "@/lib/grading-report-handoff";
import { getStoredGeminiKey } from "@/lib/gemini-key-storage";
import { finalizeLatestStudySession } from "@/lib/study-tracker";
import {
  getSpeakingQuestionLatestScore,
  getSpeakingVisibleTopicById,
  saveSpeakingReport,
} from "@/lib/speaking-storage";
import type { SpeakingAttemptReport, SpeakingQuestion, SpeakingRoundNum } from "@/types/speaking";

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function ReadSpeakSession({
  topicId,
  round,
  startWithRedeem = false,
  redeemQuestionId = null,
  presetQuestionId,
  onComplete,
  embedded = false,
  forceUnlockHints = false,
  attemptSource,
}: {
  topicId: string;
  round: SpeakingRoundNum;
  startWithRedeem?: boolean;
  redeemQuestionId?: string | null;
  /** Skip the "choose a question" step and go straight to prep for this question — used when the course journey has already fixed which question this exercise runs. */
  presetQuestionId?: string;
  /** Course context is already a paid enrollment, so the pattern + vocabulary panel is never VIP-gated there. */
  forceUnlockHints?: boolean;
  /** When set, the report is handed back instead of navigating to the report page — used by the course journey so the learner never leaves the session. */
  onComplete?: (report: SpeakingAttemptReport) => void;
  /** Drop the page-level back links and outer chrome when hosted inside another shell (the course session modal). */
  embedded?: boolean;
  /** "placement" tells the report route to skip the AI-credit charge — the one-time skill test shouldn't cost the learner's monthly quota. */
  attemptSource?: "placement";
}) {
  const router = useRouter();
  const { effectiveTier } = useEffectiveTier();
  const vipGate = useVipAiFeedbackGate();
  const [bankRefreshTick, setBankRefreshTick] = useState(0);
  const topic = useMemo(
    () => getSpeakingVisibleTopicById(topicId, round),
    [topicId, round, bankRefreshTick],
  );

  // Cold start (e.g. opened straight from the course journey, never visited the
  // standalone speaking hub): the locally-cached topic bank can be empty. Pull
  // once from Supabase and recompute rather than showing "Topic not found."
  useEffect(() => {
    if (topic || !embedded) return;
    let cancelled = false;
    pullContentBankSnapshotFromSupabase()
      .then(() => {
        if (!cancelled) setBankRefreshTick((n) => n + 1);
      })
      .catch((e) => console.warn("[ReadSpeakSession] topic hydration failed", e));
    return () => {
      cancelled = true;
    };
  }, [topic, embedded]);

  const roundBase = `/practice/production/read-and-speak/round/${round}`;
  const [prepChoice, setPrepChoice] = useState(3);
  const [phase, setPhase] = useState<
    "prep-pick" | "prep-run" | "pick-question" | "record"
  >("pick-question");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [selectedQuestion, setSelectedQuestion] = useState<SpeakingQuestion | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [waitingForGrade, setWaitingForGrade] = useState(false);
  const [questionScoreTick, setQuestionScoreTick] = useState(0);

  const capture = useSpeechCapture();
  const { transcript, setTranscript, listening, transcribing } = capture;
  const speechError = capture.error;
  const startListening = capture.start;
  const stopRecognition = capture.cancel;
  const stopAndTranscribe = capture.stop;

  const isVip = effectiveTier === "vip";
  const notesApi = useSpeakingPatternNotes(
    selectedQuestion ? `${topicId}:${selectedQuestion.id}` : null,
  );
  const [editingNotes, setEditingNotes] = useState(false);

  useEffect(() => {
    if (phase !== "prep-run") return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === "prep-run" && secondsLeft === 0) setPhase("record");
  }, [phase, secondsLeft]);

  useEffect(() => {
    const bump = () => setQuestionScoreTick((n) => n + 1);
    window.addEventListener("ep-speaking-storage", bump);
    window.addEventListener("focus", bump);
    return () => {
      window.removeEventListener("ep-speaking-storage", bump);
      window.removeEventListener("focus", bump);
    };
  }, []);

  if (!topic) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <p className="font-bold">Topic not found.</p>
        {!embedded ? (
          <Link href="/practice/production/read-and-speak" className="mt-4 inline-block text-ep-blue">
            Back to rounds
          </Link>
        ) : null}
      </div>
    );
  }

  const wc = countWords(transcript);
  const canSubmit = wc >= 15;
  const stepNum = phase === "pick-question" ? 1 : phase === "record" ? 3 : 2;

  const startPrep = () => {
    setSecondsLeft(prepChoice * 60);
    setPhase("prep-run");
  };

  const selectQuestion = (q: SpeakingQuestion) => {
    setSelectedQuestion(q);
    setPhase("prep-pick");
    setEditingNotes(false);
    setTranscript("");
    stopRecognition();
  };

  const goToReport = async (report: SpeakingAttemptReport) => {
    try {
      await finalizeLatestStudySession({
        exerciseType: "read_then_speak",
        setId: `r${round}-${topicId}`,
        score: report.score160,
        completed: true,
        submissionPayload: {
          kind: "read_then_speak",
          topicId: topic.id,
          questionId: selectedQuestion?.id ?? null,
          titleEn: topic.titleEn,
          titleTh: topic.titleTh,
          promptEn: selectedQuestion?.promptEn ?? "",
          promptTh: selectedQuestion?.promptTh ?? "",
          transcript,
        },
        reportPayload: report,
      });
    } catch (e) {
      console.warn("[ReadSpeakSession] finalize study session failed", e);
    }
    stashReportForNavigation(report.attemptId, report);
    saveSpeakingReport(report);
    if (onComplete) {
      onComplete(report);
    } else {
      await router.push(`/practice/production/read-and-speak/report/${report.attemptId}`);
    }
  };

  const submitWithGemini = async () => {
    if (!canSubmit || !topic || !selectedQuestion) return;
    if (!vipGate.confirmBeforeAiSubmit()) return;
    const previousQuestionScore = getSpeakingQuestionLatestScore(topic.id, selectedQuestion.id);
    const redeemedForSameQuestion =
      startWithRedeem && redeemQuestionId === selectedQuestion.id && Boolean(previousQuestionScore);
    const id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `sp-${Date.now()}`;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const geminiKey = getStoredGeminiKey();
      const res = await fetch("/api/speaking-report", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey ? { "x-gemini-api-key": geminiKey } : {}),
        },
        body: JSON.stringify({
          attemptId: id,
          topicId: topic.id,
          questionId: selectedQuestion.id,
          topicTitleEn: topic.titleEn,
          topicTitleTh: topic.titleTh,
          questionPromptEn: selectedQuestion.promptEn,
          questionPromptTh: selectedQuestion.promptTh,
          prepMinutes: prepChoice,
          transcript,
          speakingRound: round,
          redeemed: redeemedForSameQuestion,
          previousScore160: redeemedForSameQuestion ? previousQuestionScore?.score160 ?? null : null,
          source: attemptSource,
        }),
      });
      const outcome = await readGradingSubmitResponse<SpeakingAttemptReport>(res);
      let report: SpeakingAttemptReport;
      if (outcome.kind === "pending") {
        // The recording's transcript is saved server-side. Waiting IS the retry
        // — every poll runs another grading pass — so this is reassurance.
        setWaitingForGrade(true);
        const waited = await waitForGradingJob<SpeakingAttemptReport>(outcome.attemptId);
        setWaitingForGrade(false);
        if (waited.kind === "abandoned") throw new Error(waited.message);
        if (waited.kind === "still-working") {
          setSubmitError(
            "ยังตรวจไม่เสร็จ แต่งานของคุณถูกเก็บไว้แล้ว — กลับมาดูผลได้ในอีกสักครู่",
          );
          return;
        }
        report = waited.report;
      } else {
        report = outcome.report;
      }
      if (!report.attemptId || report.score160 === undefined) {
        throw new Error("Invalid response from grading service");
      }
      vipGate.recordSuccessfulAiSubmit();
      await goToReport(report);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StudySessionBoundary
      skill="production"
      exerciseType="read_then_speak"
      setId={`r${round}-${topicId}`}
    >
    {!embedded ? <PersistentWeaknessModal skill="speaking" /> : null}
    <div className={embedded ? "relative space-y-6" : "relative mx-auto max-w-3xl space-y-6 px-4 py-8"}>
      {submitting ? (
        <GradingProgressLoader
          eyebrow={waitingForGrade ? GRADING_PENDING_TH : "Grading your speaking"}
        />
      ) : null}
      {!embedded ? (
        <Link href={roundBase} className="text-sm font-bold text-ep-blue hover:underline">
          ← Round {round} topics
        </Link>
      ) : null}
      {/* Step indicator */}
      <div className="flex items-center gap-1">
        {["อ่านโจทย์", "เตรียมตัว", "พูด & ส่ง"].map((label, i) => {
          const n = i + 1;
          const active = n === stepNum;
          const done = n < stepNum;
          return (
            <div key={label} className="flex flex-1 items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  active ? "bg-[#004AAD] text-white" : done ? "bg-[#004AAD]/15 text-[#004AAD]" : "bg-slate-100 text-slate-400"
                }`}
              >
                {done ? "✓" : n}
              </span>
              <span className={`text-xs font-semibold hidden sm:inline ${active ? "text-[#004AAD]" : "text-slate-400"}`}>
                {label}
              </span>
              {n < 3 ? <span className="h-px flex-1 bg-slate-200" /> : null}
            </div>
          );
        })}
      </div>

      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-[10px] font-bold uppercase tracking-widest text-ep-blue">อ่านแล้วพูด · Round {round}</p>
        <h1 className="mt-1 text-xl font-black text-slate-900">{topic.titleEn}</h1>
        <p className="text-sm text-neutral-500">{topic.titleTh}</p>
      </header>

      {phase === "prep-pick" && selectedQuestion ? (
        <>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-ep-blue">เตรียมตัว · คำถามของคุณ</p>
          <div className="mt-2 rounded-xl bg-slate-50 p-3.5">
            <p className="text-sm font-bold text-slate-900">{selectedQuestion.promptEn}</p>
            <p className="mt-1 text-sm text-slate-600">{selectedQuestion.promptTh}</p>
          </div>
          <p className="mt-4 text-sm font-bold text-slate-700">จับเวลาเตรียมตัว</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPrepChoice(n)}
                className={`rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
                  prepChoice === n ? "bg-[#004AAD] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {n} นาที
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={startPrep}
              className="flex-1 rounded-xl bg-[#004AAD] py-3 text-sm font-bold text-white hover:opacity-90"
            >
              เริ่มจับเวลา {prepChoice} นาที
            </button>
            <button
              type="button"
              onClick={() => setPhase("record")}
              className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
            >
              ข้ามไปพูดเลย →
            </button>
          </div>
        </div>
        <ClassVocabPanel task="speak" prompt={selectedQuestion.promptEn} context={topic.titleEn} />
        {isVip ? <SpeakingNotesEditor api={notesApi} /> : null}
        </>
      ) : null}

      {phase === "prep-run" && selectedQuestion ? (
        <>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-ep-blue">กำลังเตรียมตัว</p>
          <p className="mt-2 text-sm font-bold text-slate-800">{selectedQuestion.promptEn}</p>
          <p className="mt-6 font-mono text-4xl sm:text-6xl font-black text-[#004AAD]">
            {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
          </p>
          <p className="mt-2 text-xs text-slate-400">โครง: เลือกข้าง → 2 เหตุผล → ตัวอย่างสั้น → สรุป</p>
          <button
            type="button"
            onClick={() => setPhase("record")}
            className="mt-5 w-full rounded-xl bg-[#004AAD] py-3 text-sm font-bold text-white hover:opacity-90"
          >
            พร้อมพูดแล้ว →
          </button>
        </div>
        <ClassVocabPanel task="speak" prompt={selectedQuestion.promptEn} context={topic.titleEn} />
        {isVip ? <SpeakingNotesEditor api={notesApi} /> : null}
        </>
      ) : null}

      {phase === "pick-question" ? (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-widest text-ep-blue">บทอ่าน / โจทย์</p>
            <p className="mt-2 text-sm leading-6 text-slate-800">{topic.promptEn}</p>
            <p className="mt-1 text-sm leading-6 text-slate-500">{topic.promptTh}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-bold text-slate-800">เลือกคำถามที่จะตอบ</p>
            <p className="mt-0.5 text-xs text-slate-400">อ่านคำถาม แล้วแตะเพื่อไปเตรียมตัว</p>
            <div key={questionScoreTick} className="mt-3 space-y-2">
              {topic.questions.map((q, i) => {
                const latest = getSpeakingQuestionLatestScore(topic.id, q.id);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => selectQuestion(q)}
                    className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left transition-all hover:border-[#004AAD] hover:shadow-md"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#004AAD]/10 text-xs font-bold text-[#004AAD]">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900">{q.promptEn}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{q.promptTh}</span>
                    </span>
                    {latest ? (
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-[#004AAD]" title="คะแนนล่าสุด">
                        {latest.score160}
                      </span>
                    ) : (
                      <span className="shrink-0 text-slate-300">→</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      ) : null}

      {phase === "record" && selectedQuestion ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <p className="text-sm font-bold text-slate-900">{selectedQuestion.promptEn}</p>
            <p className="mt-1 text-sm text-slate-600">{selectedQuestion.promptTh}</p>
          </div>

          {isVip ? (
            editingNotes ? (
              <div className="mt-3">
                <SpeakingNotesEditor api={notesApi} onDone={() => setEditingNotes(false)} />
              </div>
            ) : notesApi.hasNotes ? (
              <SpeakingNotesCard api={notesApi} onEdit={() => setEditingNotes(true)} />
            ) : (
              <button
                type="button"
                onClick={() => setEditingNotes(true)}
                className="mt-3 w-full rounded-xl border border-dashed border-[#004AAD]/30 bg-[#004AAD]/[0.03] py-2.5 text-xs font-bold text-[#004AAD] hover:bg-[#004AAD]/[0.07]"
              >
                📝 จดโน้ตลงแพตเทิร์นก่อนพูด
              </button>
            )
          ) : null}

          <ClassVocabPanel
            task="speak"
            prompt={selectedQuestion.promptEn}
            context={topic.titleEn}
            answer={transcript}
            compact
            className="mt-3"
          />

          <TeacherSamplePlayer
            target={{
              kind: "standalone_read_then_speak",
              ref: selectedQuestion.id,
              questionType: "read_then_speak",
            }}
          />

          {speechError ? <p className="mt-3 text-sm font-semibold text-red-600">{speechError}</p> : null}

          <div className="mt-4">
            {transcribing ? (
              <div className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-100 py-3.5 text-base font-bold text-slate-600">
                <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-slate-400" />
                กำลังถอดเสียงเป็นข้อความ…
              </div>
            ) : !listening ? (
              <button
                type="button"
                onClick={() => void startListening()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#004AAD] py-3.5 text-base font-bold text-white hover:opacity-90"
              >
                🎙️ เริ่มพูด
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void stopAndTranscribe()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3.5 text-base font-bold text-white hover:opacity-90"
              >
                <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-white" />
                ⏺ กำลังอัดเสียง… แตะเพื่อหยุด
              </button>
            )}
          </div>

          <label className="mt-4 block text-sm font-bold text-slate-700">
            ข้อความจากเสียงพูด · แก้ไขได้ก่อนส่ง
            <textarea
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              rows={8}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-sm focus:border-[#004AAD] focus:outline-none"
              placeholder="ข้อความจะขึ้นตอนคุณพูด (live caption) หรือพิมพ์/วางเองได้…"
            />
          </label>
          <p className="mt-1 text-[11px] text-slate-400">
            บางเบราว์เซอร์จะยังไม่ขึ้นข้อความระหว่างพูด — กด “หยุด” แล้วระบบจะถอดเสียงให้เอง · แก้ไขเพิ่มได้ก่อนส่ง
          </p>
          <SpeechPunctuationNote className="mt-2" />

          <div className="mt-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className={wc >= 15 ? "text-emerald-600" : "text-slate-500"}>{wc} / 15 คำขั้นต่ำ</span>
              {wc >= 15 ? (
                <span className="text-emerald-600">พร้อมส่ง ✓</span>
              ) : (
                <span className="text-slate-400">พูด/พิมพ์ต่ออีกนิด</span>
              )}
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${wc >= 15 ? "bg-emerald-500" : "bg-[#004AAD]"}`}
                style={{ width: `${Math.min(100, (wc / 15) * 100)}%` }}
              />
            </div>
          </div>

          {submitError ? <p className="mt-2 text-sm font-semibold text-red-600">{submitError}</p> : null}

          <div className="mt-4">
            <VipAiFeedbackQuotaBanner />
          </div>

          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            <button
              type="button"
              onClick={() => {
                stopRecognition();
                setPhase("pick-question");
                setSelectedQuestion(null);
              }}
              className="py-2 font-semibold text-slate-500 hover:text-[#004AAD]"
            >
              ← เลือกคำถามอื่น
            </button>
            {!embedded ? (
              <Link href={roundBase} className="py-2 font-semibold text-slate-500 hover:text-[#004AAD]">
                หัวข้ออื่นในรอบนี้
              </Link>
            ) : null}
          </div>

          <StickyExamCTA>
            <button
              type="button"
              disabled={!canSubmit || submitting || transcribing}
              onClick={submitWithGemini}
              className="w-full rounded-xl bg-[#004AAD] py-3.5 text-base font-bold text-[#FFCC00] hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "กำลังตรวจ…" : transcribing ? "กำลังถอดเสียง…" : "ส่งคำตอบ →"}
            </button>
          </StickyExamCTA>
        </div>
      ) : null}
      <SpeakingHintPanel unlocked={forceUnlockHints || effectiveTier === "vip"} />
    </div>
    </StudySessionBoundary>
  );
}
