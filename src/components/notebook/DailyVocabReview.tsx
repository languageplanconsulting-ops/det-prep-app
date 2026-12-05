"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { NotebookVocabQuiz } from "@/components/notebook/NotebookVocabQuiz";
import { useTargetScore } from "@/hooks/useTargetScore";
import { targetVocabDeck } from "@/lib/dictation-vocab";
import { hydrateNotebookFromServer, loadNotebook, recordVocabReviewCorrect } from "@/lib/notebook-storage";
import type { NotebookEntry } from "@/types/writing";

/** Local day the daily review was last offered — it pops up at most once a day. */
const SHOWN_KEY = "ep-daily-vocab-review-day";
/** Fewer saved words than this and there is nothing worth a pop-up yet. */
const MIN_WORDS = 3;
const QUESTIONS = 5;

/** Wrong-answer meanings for a learner whose notebook is still small. */
const FALLBACK_MEANINGS = [
  "ตัดสินใจ",
  "เดินทาง",
  "สะดวกสบาย",
  "ความรับผิดชอบ",
  "อย่างรวดเร็ว",
  "เพื่อนร่วมงาน",
  "สิ่งแวดล้อม",
  "ประสบการณ์",
  "เป็นห่วง",
  "ปรับปรุง",
];

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Once a day on the practice home: "ทบทวนคำศัพท์วันนี้" — 5 questions (meaning, and true/false
 * "spelled right?" for words with a stored misspelling) over the words the learner missed in
 * Listen & Type or the Real Word level test, the ones their target score needs first.
 * A word leaves the deck after a correct answer on two different days.
 */
export function DailyVocabReview() {
  const target = useTargetScore();
  const [entries, setEntries] = useState<NotebookEntry[] | null>(null);
  const [stage, setStage] = useState<"hidden" | "prompt" | "quiz">("hidden");
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
    if (localStorage.getItem(SHOWN_KEY) === today()) return;
    let alive = true;
    void hydrateNotebookFromServer()
      .catch(() => loadNotebook())
      .then((list) => {
        if (alive) setEntries(list);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Words already answered right today wait for tomorrow — that's the second day that masters them.
  const deck = useMemo(
    () => (entries ? targetVocabDeck(entries, target).filter((e) => e.wordInfo?.lastOkDay !== today()) : []),
    [entries, target],
  );

  useEffect(() => {
    if (stage !== "hidden" || deck.length < MIN_WORDS) return;
    // Don't stack on top of another pop-up (e.g. the new-user Mini-Diagnosis prompt); try again next visit.
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    localStorage.setItem(SHOWN_KEY, today());
    setStage("prompt");
  }, [deck.length, stage]);

  if (!portalReady || stage === "hidden") return null;

  if (stage === "quiz") {
    // Thai only — some older notebook cards hold an English phrase (or "คำศัพท์: …") where the meaning goes.
    const extra = [
      ...(entries ?? []).filter((e) => e.categoryIds.includes("vocabulary")).map((e) => e.titleTh),
      ...FALLBACK_MEANINGS,
    ].filter((m) => /[\u0E00-\u0E7F]/.test(m ?? "") && !/[a-z]{3,}/i.test(m ?? ""));
    return (
      <NotebookVocabQuiz
        deck={deck}
        title="🎯 ทบทวนคำศัพท์วันนี้"
        maxQuestions={QUESTIONS}
        keepOrder
        speakWords
        spellingQuestions
        extraMeanings={extra}
        onMastered={(id) => {
          recordVocabReviewCorrect(id);
        }}
        onClose={() => setStage("hidden")}
      />
    );
  }

  const n = Math.min(QUESTIONS, deck.length);
  return createPortal(
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-vocab-review-title"
      onClick={() => setStage("hidden")}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-3xl">📚</p>
        <h2 id="daily-vocab-review-title" className="mt-2 text-lg font-bold text-slate-900">
          ทบทวนคำศัพท์วันนี้ {n} คำ
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          คำที่คุณเคยพลาดใน Listen &amp; Type หรือ Real Word{target ? ` และจำเป็นสำหรับเป้า ${target} คะแนน` : ""} · ความหมาย +
          สะกดถูกไหม · ใช้เวลาไม่ถึง 1 นาที
        </p>
        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
          {deck
            .slice(0, n)
            .map((e) => e.titleEn)
            .join(" · ")}
        </p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setStage("hidden")}
            className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
          >
            ไว้พรุ่งนี้
          </button>
          <button
            type="button"
            onClick={() => setStage("quiz")}
            className="flex-[2] rounded-xl bg-[#004AAD] px-4 py-2.5 text-sm font-bold text-[#FFCC00]"
          >
            เริ่มเลย →
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
