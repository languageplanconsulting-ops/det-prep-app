"use client";

import Link from "next/link";
import { SpeechPunctuationNote } from "@/components/speaking/SpeechPunctuationNote";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClassVocabPanel } from "@/components/class-vocab/ClassVocabPanel";
import { GradingProgressLoader } from "@/components/ui/GradingProgressLoader";
import { BrutalPanel } from "@/components/ui/BrutalPanel";
import { StudySessionBoundary } from "@/components/practice/StudySessionBoundary";
import { PersistentWeaknessModal } from "@/components/practice/PersistentWeaknessModal";
import { InteractiveSpeakingHintPanel } from "@/components/interactive-speaking/InteractiveSpeakingHintPanel";
import { TeacherSamplePlayer } from "@/components/speaking-samples/TeacherSamplePlayer";
import { VipAiFeedbackQuotaBanner } from "@/components/vip/VipAiFeedbackQuotaBanner";
import { useEffectiveTier } from "@/hooks/useEffectiveTier";
import { useVipAiFeedbackGate } from "@/hooks/useVipAiFeedbackGate";
import {
  emitVipApiCreditNotice,
  thInteractiveSpeakingInsufficientCredits,
  thInteractiveSpeakingStartConfirm,
  VIP_INTERACTIVE_SPEAKING_API_CALLS_PER_SESSION,
} from "@/lib/vip-ai-feedback-quota";
import { stashReportForNavigation } from "@/lib/grading-report-handoff";
import { finalizeLatestStudySession } from "@/lib/study-tracker";
import { getStoredGeminiKey } from "@/lib/gemini-key-storage";
import {
  INTERACTIVE_SPEAKING_FOLLOWUP_COUNT,
  INTERACTIVE_SPEAKING_MAX_SPEAK_SECONDS,
  INTERACTIVE_SPEAKING_PREP_SECONDS,
  INTERACTIVE_SPEAKING_TURN_COUNT,
} from "@/lib/interactive-speaking-constants";
import {
  getLatestInteractiveSpeakingReportForScenario,
  saveInteractiveSpeakingReport,
} from "@/lib/interactive-speaking-storage";
import {
  createBrowserSpeechRecognition,
  isBrowserSpeechRecognitionAvailable,
  type WebSpeechRecognitionInstance,
} from "@/lib/browser-speech-recognition";
import { pickMediaRecorderMimeType, transcribeAudioBlobClient } from "@/lib/client-audio-transcribe";
import { LANDING_PAGE_GRID_BG } from "@/lib/landing-page-visual";
import type { InteractiveSpeakingAttemptReport } from "@/types/interactive-speaking";
import type { InteractiveSpeakingScenario } from "@/types/interactive-speaking";

type CompletedTurn = {
  questionEn: string;
  questionTh: string;
  transcript: string;
};

type Phase =
  | "intro"
  | "loading-q"
  | "playing"
  | "prep"
  | "record"
  | "review"
  | "grading";

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function interactiveSpeakingStartCreditConfirm(): string {
  return "Starting this interactive speaking session will not use a credit yet.\n\nThe feedback credit will only be counted when you finish and submit for feedback.\n\nContinue?";
}

/** Short click when the answer window opens (prep → record). */
function playAnswerCueSound(): void {
  if (typeof window === "undefined") return;
  try {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(1400, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.1, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.07);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    /* ignore */
  }
}

const DEFAULT_INTERACTIVE_TTS_ORDER = [
  "deepgram",
  "inworld",
  "gemini",
  "elevenlabs",
] as const satisfies readonly ("deepgram" | "inworld" | "gemini" | "elevenlabs")[];

function interactiveSpeakingTtsTryOrder(): ("deepgram" | "inworld" | "gemini" | "elevenlabs")[] {
  const raw = process.env.NEXT_PUBLIC_INTERACTIVE_SPEAKING_TTS_ORDER?.trim();
  if (!raw) return [...DEFAULT_INTERACTIVE_TTS_ORDER];
  const allowed = new Set<string>(["deepgram", "inworld", "gemini", "elevenlabs"]);
  const parsed = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => allowed.has(s)) as ("deepgram" | "inworld" | "gemini" | "elevenlabs")[];
  return parsed.length > 0 ? parsed : [...DEFAULT_INTERACTIVE_TTS_ORDER];
}

async function playQuestionAudioFromApi(
  text: string,
  provider: "deepgram" | "inworld" | "gemini" | "elevenlabs",
  onPlaybackStart?: () => void,
): Promise<boolean> {
  try {
    const res = await fetch("/api/speech-synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, provider }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      audioBase64?: string;
      mimeType?: string;
      error?: string;
      providerUsed?: string;
      ttsFallbackReason?: string;
    };
    if (!data.audioBase64 || !data.mimeType) return false;
    if (process.env.NODE_ENV === "development") {
      const extra =
        data.ttsFallbackReason === "inworld_text_limit"
          ? " (prompt too long for Inworld)"
          : data.ttsFallbackReason === "deepgram_text_limit"
            ? " (prompt too long for Deepgram)"
            : "";
      console.info(
        `[interactive-speaking TTS] requested ${provider} → server used ${data.providerUsed ?? "?"}${extra}`,
      );
    }
    await new Promise<void>((resolve) => {
      const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
      // `playing` is the first moment sound actually reaches the learner — `play()` resolving only
      // means the request was accepted. The UI waits for this before it claims to be speaking.
      audio.onplaying = () => onPlaybackStart?.();
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      void audio.play().catch(() => resolve());
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Tries providers in order (default: Deepgram → Inworld → Gemini → ElevenLabs).
 * Override with `NEXT_PUBLIC_INTERACTIVE_SPEAKING_TTS_ORDER` (comma-separated: deepgram, inworld, gemini, elevenlabs).
 */
async function playQuestionTts(text: string, onPlaybackStart?: () => void): Promise<void> {
  for (const provider of interactiveSpeakingTtsTryOrder()) {
    if (await playQuestionAudioFromApi(text, provider, onPlaybackStart)) return;
  }
}

export function InteractiveSpeakingSession({
  scenario,
  startWithRedeem = false,
  onComplete,
  embedded = false,
  attemptSource,
}: {
  scenario: InteractiveSpeakingScenario;
  /** When URL has `?redeem=1`, show last score and pulse the start button. */
  startWithRedeem?: boolean;
  /** When set (course journey), stay in place and hand the report back. */
  onComplete?: (report: InteractiveSpeakingAttemptReport) => void;
  embedded?: boolean;
  /** "placement" tells /start and /report to skip the AI-credit reservation/charge — the one-time skill test shouldn't cost the learner's monthly quota. */
  attemptSource?: "placement";
}) {
  const router = useRouter();
  const { isAdmin, previewEligible, effectiveTier } = useEffectiveTier();
  const soft = true;
  const vipGate = useVipAiFeedbackGate();
  const lastAttempt = useMemo(
    () => getLatestInteractiveSpeakingReportForScenario(scenario.id),
    [scenario.id],
  );
  const attemptId = useMemo(() => {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
    return `is_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }, []);

  const [phase, setPhase] = useState<Phase>("intro");
  const [turn, setTurn] = useState(1);
  const [completed, setCompleted] = useState<CompletedTurn[]>([]);
  const [currentQ, setCurrentQ] = useState({ en: "", th: "" });
  const [prepLeft, setPrepLeft] = useState(INTERACTIVE_SPEAKING_PREP_SECONDS);
  const [recLeft, setRecLeft] = useState(INTERACTIVE_SPEAKING_MAX_SPEAK_SECONDS);
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  /** True while the Web Speech API is capturing (no server transcribe). */
  const [browserSttActive, setBrowserSttActive] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showQuestionHint, setShowQuestionHint] = useState(false);
  /**
   * True once sound has actually reached the learner for this turn. The TTS round-trip takes a
   * second or two, and until it lands there is nothing to listen to — offering the question text in
   * that window lets a learner read the prompt they were supposed to hear, which is the one thing
   * this task measures. Audio first, then the text becomes available.
   */
  const [audioStarted, setAudioStarted] = useState(false);

  const transcriptRef = useRef("");
  const answerCueTurnRef = useRef(0);
  const completedRef = useRef<CompletedTurn[]>([]);
  const currentQRef = useRef({ en: "", th: "" });
  const recordGenRef = useRef(0);
  const typedBeforeMicRef = useRef("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  /** Browser Web Speech API — no Gemini upload when active. */
  const speechRecognitionRef = useRef<WebSpeechRecognitionInstance | null>(null);
  const browserSttUserStopRef = useRef(false);
  const browserSttDiscardRef = useRef(false);
  const browserSpeechFinalRef = useRef("");
  const runTurnSubmissionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    completedRef.current = completed;
  }, [completed]);

  useEffect(() => {
    currentQRef.current = currentQ;
  }, [currentQ]);

  useEffect(() => {
    setShowQuestionHint(false);
  }, [currentQ.en, turn]);

  useEffect(() => {
    if (phase !== "record") return;
    if (answerCueTurnRef.current === turn) return;
    answerCueTurnRef.current = turn;
    playAnswerCueSound();
  }, [phase, turn]);

  const forceStopMedia = useCallback(() => {
    recordGenRef.current += 1;
    const sr = speechRecognitionRef.current;
    if (sr) {
      browserSttDiscardRef.current = true;
      browserSttUserStopRef.current = false;
      try {
        sr.abort();
      } catch {
        /* ignore */
      }
      speechRecognitionRef.current = null;
    }
    const mr = mediaRecorderRef.current;
    if (mr && (mr.state === "recording" || mr.state === "paused")) {
      try {
        mr.stop();
      } catch {
        /* ignore */
      }
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaRecorderRef.current = null;
    mediaStreamRef.current = null;
    mediaChunksRef.current = [];
    setListening(false);
    setTranscribing(false);
    setBrowserSttActive(false);
  }, []);

  useEffect(() => {
    return () => forceStopMedia();
  }, [forceStopMedia]);

  const stopRecordingAfterAnswer = useCallback(() => {
    const sr = speechRecognitionRef.current;
    if (sr) {
      browserSttUserStopRef.current = true;
      try {
        sr.stop();
      } catch {
        /* ignore */
      }
      return;
    }
    const mr = mediaRecorderRef.current;
    if (mr && mr.state === "recording") {
      mr.stop();
    }
  }, []);

  useEffect(() => {
    if (phase !== "prep") return;
    const id = window.setInterval(() => {
      setPrepLeft((s) => {
        if (s <= 1) {
          window.setTimeout(() => {
            setPhase("record");
            setRecLeft(INTERACTIVE_SPEAKING_MAX_SPEAK_SECONDS);
            startRecordingRef.current?.();
          }, 0);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const startRecordingRef = useRef<(() => void) | null>(null);

  const startRecording = useCallback(() => {
    void (async () => {
      const myGen = recordGenRef.current + 1;
      recordGenRef.current = myGen;
      typedBeforeMicRef.current = transcriptRef.current;

      const canUploadTranscribe =
        typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
      const canBrowserStt = isBrowserSpeechRecognitionAvailable();

      if (!canBrowserStt && !canUploadTranscribe) {
        setSpeechError(
          "Recording is not supported in this browser. Type your answer in the box below.",
        );
        setRecLeft(0);
        return;
      }

      setSpeechError(null);
      setRecLeft(INTERACTIVE_SPEAKING_MAX_SPEAK_SECONDS);
      mediaChunksRef.current = [];

      const tryStartBrowserSpeech = (): boolean => {
        if (!canBrowserStt) return false;
        const recognition = createBrowserSpeechRecognition();
        if (!recognition) return false;

        browserSttDiscardRef.current = false;
        browserSttUserStopRef.current = false;
        browserSpeechFinalRef.current = "";

        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-US";
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          if (myGen !== recordGenRef.current) return;
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const r = event.results[i]!;
            if (r.isFinal) {
              browserSpeechFinalRef.current += r[0].transcript;
            } else {
              interim += r[0].transcript;
            }
          }
          const speech = (browserSpeechFinalRef.current + interim).trim();
          const merged = [typedBeforeMicRef.current.trim(), speech].filter(Boolean).join(" ").trim();
          transcriptRef.current = merged;
          setTranscript(merged);
        };

        recognition.onerror = (event) => {
          if (event.error === "aborted") return;
          if (myGen !== recordGenRef.current) return;
          if (event.error === "not-allowed") {
            setSpeechError(
              "Speech recognition was blocked or limited on this device. Allow the microphone, or type your answer below. iPad Safari can be limited here.",
            );
            setRecLeft(0);
            setListening(false);
            setBrowserSttActive(false);
            speechRecognitionRef.current = null;
          }
        };

        recognition.onend = () => {
          if (myGen !== recordGenRef.current) return;
          if (browserSttDiscardRef.current) {
            speechRecognitionRef.current = null;
            setListening(false);
            setBrowserSttActive(false);
            return;
          }
          if (browserSttUserStopRef.current) {
            speechRecognitionRef.current = null;
            setListening(false);
            setBrowserSttActive(false);
            setSpeechError(null);
            void runTurnSubmissionRef.current?.();
            return;
          }
          const r = speechRecognitionRef.current;
          if (r) {
            try {
              r.start();
            } catch {
              /* already running */
            }
          }
        };

        try {
          recognition.start();
        } catch {
          return false;
        }

        speechRecognitionRef.current = recognition;
        setBrowserSttActive(true);
        setListening(true);
        return true;
      };

      if (tryStartBrowserSpeech()) {
        return;
      }

      if (!canUploadTranscribe) {
        setSpeechError(
          "Speech recognition did not start. On iPad/Safari, type your answer in the box below and you can still complete the scoring normally.",
        );
        setRecLeft(0);
        return;
      }

      setBrowserSttActive(false);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (myGen !== recordGenRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        const mime = pickMediaRecorderMimeType();
        const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : {});

        mr.ondataavailable = (e) => {
          if (e.data.size > 0) mediaChunksRef.current.push(e.data);
        };

        mr.onstop = async () => {
          if (myGen !== recordGenRef.current) return;
          stream.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
          mediaRecorderRef.current = null;

          const chunks = mediaChunksRef.current;
          mediaChunksRef.current = [];
          const blob = new Blob(chunks, { type: mime || "audio/webm" });

          setListening(false);
          setTranscribing(true);
          try {
            const text = await transcribeAudioBlobClient(blob);
            if (myGen !== recordGenRef.current) return;
            const merged = [typedBeforeMicRef.current.trim(), text].filter(Boolean).join(" ").trim();
            transcriptRef.current = merged;
            setTranscript(merged);
            setSpeechError(null);
          } catch (e) {
            if (myGen !== recordGenRef.current) return;
            setSpeechError(
              e instanceof Error
                ? e.message
                : "Could not transcribe audio. Edit your text below or try again.",
            );
          } finally {
            if (myGen !== recordGenRef.current) return;
            setTranscribing(false);
            void runTurnSubmissionRef.current?.();
          }
        };

        mediaRecorderRef.current = mr;
        mr.start(250);
        setListening(true);
      } catch {
        if (myGen !== recordGenRef.current) return;
        setSpeechError("Microphone permission denied or unavailable. You can type your answer.");
        setRecLeft(0);
        setListening(false);
      }
    })();
  }, []);

  useEffect(() => {
    startRecordingRef.current = () => {
      startRecording();
    };
  }, [startRecording]);

  useEffect(() => {
    if (phase !== "record" || !listening) return;
    const id = window.setInterval(() => {
      setRecLeft((s) => {
        if (s <= 1) {
          window.setTimeout(() => stopRecordingAfterAnswer(), 0);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, listening, stopRecordingAfterAnswer]);

  const beginTurn = useCallback(async (_turnNumber: number, qEn: string, qTh: string) => {
    forceStopMedia();
    setTranscript("");
    transcriptRef.current = "";
    setSubmitError(null);
    setCurrentQ({ en: qEn, th: qTh });
    setAudioStarted(false);
    setPhase("playing");
    await playQuestionTts(qEn, () => setAudioStarted(true));
    setPrepLeft(INTERACTIVE_SPEAKING_PREP_SECONDS);
    setPhase("prep");
  }, [forceStopMedia]);

  const startExam = useCallback(async () => {
    setSubmitError(null);
    if (!vipGate.isVip && vipGate.userId && !vipGate.hasBypassAccess) {
      if (!window.confirm(interactiveSpeakingStartCreditConfirm())) {
        return;
      }
    }
    if (vipGate.isVip) {
      if (vipGate.loading) {
        window.alert(
          "กำลังโหลดข้อมูลบัญชีอยู่ครับ โปรดรอสักครู่แล้วลองอีกครั้ง",
        );
        return;
      }
      const uid = vipGate.userId;
      if (!uid) {
        window.alert("กรุณาเข้าสู่ระบบเพื่อใช้โควต้า VIP");
        return;
      }
      const rem = vipGate.remaining;
      emitVipApiCreditNotice(rem, vipGate.limit, {
        quotaMode: vipGate.quotaMode,
        used: vipGate.used,
        weeklyRenewsAt: vipGate.renewsAt,
        monthlyRenewsAt: vipGate.planExpiresAt,
        extraRemaining: vipGate.extraLimit,
        extraExpiresAt: vipGate.extraExpiresAt,
      });
      const cost = VIP_INTERACTIVE_SPEAKING_API_CALLS_PER_SESSION;
      if (rem < cost) {
        window.alert(thInteractiveSpeakingInsufficientCredits(cost, rem));
        return;
      }
      if (
        !window.confirm(
          thInteractiveSpeakingStartConfirm({
            cost,
            remaining: rem,
            limit: vipGate.limit,
            used: vipGate.used,
            weeklyRenewsAt: vipGate.renewsAt,
            monthlyRenewsAt: vipGate.planExpiresAt,
            extraRemaining: vipGate.extraLimit,
            extraExpiresAt: vipGate.extraExpiresAt,
          }),
        )
      ) {
        return;
      }
    }
    setPhase("loading-q");
    try {
      // Admin / preview-as-VIP accounts don't consume real feedback credits, so
      // skip the server-side credit reservation. Otherwise it tries to reserve
      // against their real (non-VIP) plan, fails, and shows a misleading
      // "must be VIP" / quota error that blocks the preview.
      if (!vipGate.hasBypassAccess) {
        const res = await fetch("/api/interactive-speaking/start", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attemptId,
            scenarioId: scenario.id,
            source: attemptSource,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          alreadyReserved?: boolean;
        };
        if (!res.ok) {
          throw new Error(
            typeof data.error === "string" ? data.error : "Could not start interactive speaking.",
          );
        }
      }
      setTurn(1);
      setCompleted([]);
      completedRef.current = [];
      await beginTurn(1, scenario.starterQuestionEn, scenario.starterQuestionTh);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Could not start interactive speaking.");
      setPhase("intro");
    }
  }, [
    attemptId,
    attemptSource,
    beginTurn,
    scenario.id,
    scenario.starterQuestionEn,
    scenario.starterQuestionTh,
    vipGate.hasBypassAccess,
    vipGate.isVip,
    vipGate.loading,
    vipGate.userId,
  ]);

  const fetchNextQuestion = useCallback(
    async (nextTurn: number, history: CompletedTurn[]) => {
      const key = getStoredGeminiKey();
      const res = await fetch("/api/interactive-speaking-next", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(key ? { "x-gemini-api-key": key } : {}),
        },
        body: JSON.stringify({
          scenarioTitleEn: scenario.titleEn,
          scenarioTitleTh: scenario.titleTh,
          starterQuestionEn: scenario.starterQuestionEn,
          starterQuestionTh: scenario.starterQuestionTh,
          nextTurnNumber: nextTurn,
          history: history.map((c) => ({
            questionEn: c.questionEn,
            answerTranscript: c.transcript,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not load next question.");
      }
      return data as { questionEn: string; questionTh: string };
    },
    [scenario],
  );

  const runTurnSubmission = useCallback(async () => {
    const trimmed = transcriptRef.current.trim();
    const wc = countWords(trimmed);
    if (wc < 3) {
      setSubmitError("Speak or type at least a few words before continuing.");
      setPhase("review");
      return;
    }
    setSubmitError(null);

    const cur = currentQRef.current;
    const prevDone = completedRef.current;
    const nextCompleted: CompletedTurn[] = [
      ...prevDone,
      { questionEn: cur.en, questionTh: cur.th, transcript: trimmed },
    ];

    if (nextCompleted.length >= INTERACTIVE_SPEAKING_TURN_COUNT) {
      setCompleted(nextCompleted);
      completedRef.current = nextCompleted;
      forceStopMedia();
      setTranscript("");
      transcriptRef.current = "";
      setPhase("grading");
      const key = getStoredGeminiKey();
      try {
        const res = await fetch("/api/interactive-speaking-report", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            ...(key ? { "x-gemini-api-key": key } : {}),
          },
          body: JSON.stringify({
            attemptId,
            scenarioId: scenario.id,
            scenarioTitleEn: scenario.titleEn,
            scenarioTitleTh: scenario.titleTh,
            prepMinutes: 0,
            redeemed: startWithRedeem && Boolean(lastAttempt),
            previousScore160: startWithRedeem ? lastAttempt?.score160 ?? null : null,
            source: attemptSource,
            turns: nextCompleted.map((c, i) => ({
              turnIndex: i + 1,
              questionEn: c.questionEn,
              questionTh: c.questionTh,
              transcript: c.transcript,
            })),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "Grading failed.");
        }
        const report = data as InteractiveSpeakingAttemptReport;
        if (vipGate.isVip && vipGate.userId && !attemptSource) {
          vipGate.recordSuccessfulAiSubmit(1);
        }
        try {
          await finalizeLatestStudySession({
            exerciseType: "interactive_speaking",
            setId: scenario.id,
            score: report.score160,
            completed: true,
            submissionPayload: {
              kind: "interactive_speaking",
              scenarioId: scenario.id,
              titleEn: scenario.titleEn,
              titleTh: scenario.titleTh,
              turns: nextCompleted,
            },
            reportPayload: report,
          });
        } catch (e) {
          console.warn("[InteractiveSpeakingSession] finalize study session failed", e);
        }
        stashReportForNavigation(report.attemptId, report);
        saveInteractiveSpeakingReport(report);
        if (onComplete) {
          onComplete(report);
          return;
        }
        await router.push(`/practice/production/interactive-speaking/report/${report.attemptId}`);
      } catch (e) {
        setSubmitError(e instanceof Error ? e.message : "Grading failed.");
        setPhase("review");
      }
      return;
    }

    forceStopMedia();
    setTranscript("");
    transcriptRef.current = "";
    setCompleted(nextCompleted);
    completedRef.current = nextCompleted;

    const nextTurnNum = nextCompleted.length + 1;
    setTurn(nextTurnNum);
    setPhase("loading-q");
    try {
      const q = await fetchNextQuestion(nextTurnNum, nextCompleted);
      await beginTurn(nextTurnNum, q.questionEn, q.questionTh);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Next question failed.");
      setPhase("intro");
    }
  }, [
    attemptId,
    attemptSource,
    beginTurn,
    fetchNextQuestion,
    router,
    scenario.id,
    scenario.titleEn,
    scenario.titleTh,
    vipGate,
    forceStopMedia,
  ]);

  useEffect(() => {
    runTurnSubmissionRef.current = () => {
      void runTurnSubmission();
    };
  }, [runTurnSubmission]);

  const onAnswerTranscriptChange = useCallback((value: string) => {
    transcriptRef.current = value;
    setTranscript(value);
  }, []);

  const answerPlaceholder = useMemo(() => {
    if (phase === "playing") {
      return "Notes (optional) — you’ll speak in a moment.";
    }
    if (phase === "prep") {
      return "Optional notes before you speak…";
    }
    if (phase === "record") {
      return "Your reply will show here after this turn.";
    }
    return "Add more if you need to, then continue.";
  }, [phase]);

  const visibleTimer = useMemo(() => {
    if (phase === "prep") {
      return {
        labelTh: "เวลาคิดก่อนตอบ",
        labelEn: "Prep time",
        secondsLeft: prepLeft,
        maxSeconds: INTERACTIVE_SPEAKING_PREP_SECONDS,
        tone: "prep" as const,
      };
    }
    if (phase === "record") {
      return {
        labelTh: "เวลาพูดตอบ",
        labelEn: "Speaking time",
        secondsLeft: recLeft,
        maxSeconds: INTERACTIVE_SPEAKING_MAX_SPEAK_SECONDS,
        tone: "record" as const,
      };
    }
    return null;
  }, [phase, prepLeft, recLeft]);

  return (
    <StudySessionBoundary
      skill="production"
      exerciseType="interactive_speaking"
      setId={scenario.id}
    >
      {!embedded ? <PersistentWeaknessModal skill="speaking" /> : null}
      <div className={`min-h-screen ${LANDING_PAGE_GRID_BG}`}>
        <div className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
          <VipAiFeedbackQuotaBanner />
          {!embedded ? (
            <Link
              href="/practice/production/interactive-speaking"
              className="mb-6 inline-flex text-sm font-bold text-ep-blue underline-offset-4 hover:underline"
            >
              ← Scenarios
            </Link>
          ) : null}
          {soft ? (
            <div className="mb-6 flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#004AAD] text-xl font-extrabold text-[#FFCC00] ring-[2.5px] ring-[#FFCC00]">
                D
              </div>
              <div className="relative flex-1 rounded-2xl rounded-tl-sm border border-[#004AAD]/10 bg-white px-3.5 py-3 shadow-[0_4px_14px_rgba(15,23,42,0.06)]">
                <span className="absolute -left-[7px] top-3.5 h-0 w-0 border-y-[6px] border-r-[7px] border-y-transparent border-r-white" />
                <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-[#FFCC00] px-2.5 py-[5px] text-[10px] font-extrabold uppercase leading-none tracking-wide text-[#004AAD]">
                  <span className="text-[11px] leading-none">✨</span>Tips from P&apos;Doy
                </span>
                <p className="text-[13px] leading-6 text-slate-800">
                  เห็นแค่คำถามแรก ที่เหลือระบบถามตามที่คุณพูด · <strong>ฟัง 1 ครั้ง → เตรียม 10 วิ → พูด ~35 วิ</strong> ·
                  ตอบตรงคำถาม แล้วต่อยอด 1 ประโยค
                </p>
              </div>
            </div>
          ) : null}

          <div className="border-4 border-black bg-white p-6 shadow-[12px_12px_0_0_#000] sm:p-8">
            <p className="ep-stat text-xs font-bold uppercase tracking-widest text-ep-blue">
              Interactive speaking
            </p>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-neutral-900 sm:text-3xl">
              {scenario.titleEn}
            </h1>
            <p className="mt-2 text-sm text-neutral-600">{scenario.titleTh}</p>
            <p className="mt-4 text-xs font-bold text-neutral-500">
              {INTERACTIVE_SPEAKING_TURN_COUNT} turns (1 opening + {INTERACTIVE_SPEAKING_FOLLOWUP_COUNT}{" "}
              follow-ups) · {INTERACTIVE_SPEAKING_PREP_SECONDS}s prep · max {INTERACTIVE_SPEAKING_MAX_SPEAK_SECONDS}s
              speaking · next question loads automatically
            </p>
          </div>

          <div className="mt-6">
            <InteractiveSpeakingHintPanel unlocked={effectiveTier === "vip"} />
          </div>
          <ClassVocabPanel
            task="speak"
            prompt={scenario.starterQuestionEn}
            context={scenario.titleEn}
            className="mt-4"
          />

          <div className="mt-8 space-y-6">
            {phase === "intro" ? (
              <BrutalPanel variant="elevated" title="Ready">
                {startWithRedeem && lastAttempt ? (
                  <div className="mb-4 rounded-sm border-2 border-black bg-ep-yellow/35 px-3 py-3 text-sm text-neutral-900 shadow-[3px_3px_0_0_#000]">
                    <p className="font-black uppercase tracking-wide text-neutral-800">Redeem / try again</p>
                    <p className="mt-1 text-neutral-800">
                      Last attempt: <strong>{lastAttempt.score160}</strong>/160 ·{" "}
                      {new Date(lastAttempt.submittedAt).toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                ) : null}
                <p className="text-sm text-neutral-700">
                  Listen to each prompt, take a short breath to think, then answer out loud. Follow-ups are shaped by
                  what you say. If a turn is too short, you can add more on the next step.
                </p>
                <TeacherSamplePlayer
                  target={{
                    kind: "standalone_interactive_speaking",
                    ref: scenario.id,
                    questionType: "interactive_speaking",
                  }}
                />
                <button
                  type="button"
                  onClick={() => void startExam()}
                  className={`mt-4 border-2 border-black bg-ep-yellow px-4 py-2 text-sm font-bold shadow-[3px_3px_0_0_#000] ${
                    startWithRedeem && lastAttempt ? "ep-redeem-pulse" : ""
                  }`}
                >
                  Start scenario
                </button>
              </BrutalPanel>
            ) : null}

            {phase === "loading-q" ? (
              <BrutalPanel variant="elevated" title="Next turn">
                <GradingProgressLoader eyebrow="We are creating questions according to your answer" />
              </BrutalPanel>
            ) : null}

            {(phase === "playing" ||
              phase === "prep" ||
              phase === "record" ||
              phase === "review") &&
            currentQ.en ? (
              <BrutalPanel
                variant="elevated"
                eyebrow={`Turn ${turn} / ${INTERACTIVE_SPEAKING_TURN_COUNT}`}
                title="Conversation"
              >
                <div className="flex gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-black bg-ep-blue text-xs font-black text-white shadow-[3px_3px_0_0_#000]"
                    aria-hidden
                  >
                    EP
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    {phase === "playing" ? (
                      <div
                        className="ep-is-chat-bubble-typing rounded-2xl border-2 border-black bg-white px-4 py-4 shadow-[5px_5px_0_0_#000]"
                        role="status"
                        aria-live="polite"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="ep-typing-dot" />
                          <span className="ep-typing-dot" />
                          <span className="ep-typing-dot" />
                        </div>
                        <p className="mt-3 text-xs font-bold text-neutral-500">
                          {audioStarted ? "Listen — the question is playing." : "Loading the question audio…"}
                        </p>
                      </div>
                    ) : null}

                    {phase === "prep" ? (
                      <div className="rounded-2xl border-2 border-dashed border-neutral-300 bg-neutral-50 px-4 py-3">
                        <p className="text-sm font-bold text-neutral-800">Your turn soon</p>
                        <p className="mt-1 text-2xl font-black tabular-nums text-ep-blue">{prepLeft}s</p>
                        <p className="mt-1 text-xs text-neutral-500">Think through your answer.</p>
                      </div>
                    ) : null}

                    {(phase === "record" || phase === "review") && !showQuestionHint ? (
                      <p className="text-xs text-neutral-500">
                        The prompt was audio-only. Use <span className="font-bold">Hint</span> if you want to read it.
                      </p>
                    ) : null}

                    {/* The text unlocks only after the audio has been heard — never alongside it. */}
                    {phase !== "playing" ? (
                      <button
                        type="button"
                        onClick={() => setShowQuestionHint((v) => !v)}
                        className="rounded-sm border-2 border-black bg-ep-yellow px-3 py-1.5 text-xs font-bold shadow-[2px_2px_0_0_#000] hover:bg-ep-yellow/90"
                      >
                        {showQuestionHint ? "Hide question text" : "Hint — show question text"}
                      </button>
                    ) : null}

                    {showQuestionHint && phase !== "playing" ? (
                      <div className="rounded-xl border-2 border-black bg-white p-3 shadow-[3px_3px_0_0_#000]">
                        <p className="text-sm font-bold text-neutral-900">{currentQ.en}</p>
                        {currentQ.th.trim() ? (
                          <p className="mt-2 text-xs text-neutral-600">{currentQ.th}</p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>

                {visibleTimer ? (
                  <div
                    className={`mt-5 rounded-sm border-2 border-black p-4 shadow-[4px_4px_0_0_#000] ${
                      visibleTimer.tone === "record" ? "bg-rose-100" : "bg-ep-yellow/40"
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="ep-stat text-[10px] font-black uppercase tracking-[0.2em] text-neutral-600">
                          {visibleTimer.labelTh} / {visibleTimer.labelEn}
                        </p>
                        <p className="mt-1 text-4xl font-black tabular-nums text-neutral-900">
                          {formatCountdown(visibleTimer.secondsLeft)}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-neutral-600">
                          {visibleTimer.tone === "record"
                            ? "ตอบให้ชัดก่อนหมดเวลา 35 วินาที"
                            : "คุณมีเวลาคิดก่อนเริ่มตอบ"}
                        </p>
                      </div>
                      <div className="sm:w-56">
                        <div className="h-4 border-2 border-black bg-white">
                          <div
                            className={`h-full transition-all ${
                              visibleTimer.tone === "record" ? "bg-rose-500" : "bg-ep-blue"
                            }`}
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(
                                  100,
                                  (visibleTimer.secondsLeft / visibleTimer.maxSeconds) * 100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                        <p className="mt-2 text-right font-mono text-[10px] font-black uppercase text-neutral-500">
                          {visibleTimer.secondsLeft}s left
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {phase === "record" ? (
                  <div className="mt-6 border-t-2 border-dashed border-neutral-200 pt-4">
                    <div className="mb-3 flex items-start justify-end gap-2">
                      <div className="max-w-[85%] rounded-2xl border-2 border-black bg-ep-yellow/40 px-3 py-2 shadow-[3px_3px_0_0_#000]">
                        <p className="text-center text-xs font-black uppercase tracking-wide text-neutral-800">
                          You
                        </p>
                        <p className="text-center text-sm font-bold text-neutral-900">
                          {listening
                            ? browserSttActive
                              ? "Listening (live captions)…"
                              : "Recording…"
                            : transcribing
                              ? "Finishing up…"
                              : `${recLeft}s left`}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {phase === "record" && listening && browserSttActive ? (
                  <p className="mt-2 text-xs text-neutral-600">
                    Using your browser’s speech-to-text (no upload for transcription). Text fills in as you speak; you
                    can edit it on the next step.
                  </p>
                ) : null}

                <div className="mt-4 border-t-2 border-dashed border-neutral-200 pt-4">
                  <label className="block text-sm font-bold text-neutral-900">
                    Your reply
                    <textarea
                      value={transcript}
                      onChange={(e) => onAnswerTranscriptChange(e.target.value)}
                      readOnly={
                        phase === "playing" || (phase === "record" && (listening || transcribing))
                      }
                      rows={6}
                      placeholder={answerPlaceholder}
                      className="mt-2 w-full border-2 border-black bg-neutral-50 p-3 ep-stat text-sm text-neutral-900 placeholder:text-neutral-400 read-only:opacity-80"
                    />
                  </label>
                  <SpeechPunctuationNote className="mt-3" />
                </div>


                {phase === "review" ? (
                  <div className="mt-4">
                    {submitError ? (
                      <p className="mb-2 text-xs font-bold text-red-700">{submitError}</p>
                    ) : (
                      <p className="mb-2 text-xs text-neutral-600">
                        Ready when you are — add to your reply if needed, then continue.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => void runTurnSubmission()}
                      className="w-full border-2 border-black bg-ep-blue py-2 text-sm font-bold text-white shadow-[3px_3px_0_0_#000]"
                    >
                      {completed.length + 1 >= INTERACTIVE_SPEAKING_TURN_COUNT
                        ? "Get feedback"
                        : "Continue to next question"}
                    </button>
                  </div>
                ) : null}
              </BrutalPanel>
            ) : null}

            {phase === "grading" ? (
              <BrutalPanel variant="elevated" title="Feedback">
                <GradingProgressLoader
                  eyebrow={`Scoring your ${INTERACTIVE_SPEAKING_TURN_COUNT} answers`}
                  variant="premium"
                />
              </BrutalPanel>
            ) : null}

            {speechError ? <p className="text-sm font-bold text-red-700">{speechError}</p> : null}
          </div>
        </div>
      </div>
    </StudySessionBoundary>
  );
}
