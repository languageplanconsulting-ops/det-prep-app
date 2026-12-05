"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { sfxCelebrate, sfxCorrect, sfxWrong } from "@/lib/exam-sfx";
import { mergeNotebookEntriesLocal } from "@/lib/notebook-storage";
import {
  isRealWordTestAnswerRight,
  levelForTarget,
  REALWORD_LEVEL_SCORE_LABEL,
  REALWORD_TEST_LEVELS,
  REALWORD_TEST_PER_LEVEL,
  realWordTestCeiling,
  type RealWordTest,
  type RealWordTestAnswer,
  type RealWordTestItem,
  type RealWordTestLevel,
} from "@/lib/realword-level-test";
import type { NotebookEntry } from "@/types/writing";

/** Last result, shown on the Real Word hub panel. */
export const REALWORD_LEVEL_TEST_LAST_KEY = "ep-realword-level-test-last";
export type RealWordLevelTestLast = { ceiling: RealWordTestLevel | null; target: number; at: string };

type Phase = "loading" | "error" | "question" | "followup" | "reveal" | "levelup" | "result";

type SavedResult = { entries: NotebookEntry[]; saved: boolean } | null;

function itemAt(test: RealWordTest, levelIdx: number, itemIdx: number): RealWordTestItem | undefined {
  return test[REALWORD_TEST_LEVELS[levelIdx]!]?.[itemIdx];
}

/**
 * The adaptive Real Word level test: from A1 up, 5 words per level. All 5 right → next level;
 * the first wrong answer ends it. Then: their ceiling, the DET score it means next to their
 * desired score, and the words they missed — already saved to "คำศัพท์ที่ต้องรู้".
 */
export function RealWordLevelTest({ target }: { target: number }) {
  const [test, setTest] = useState<RealWordTest | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [levelIdx, setLevelIdx] = useState(0);
  const [itemIdx, setItemIdx] = useState(0);
  const [answers, setAnswers] = useState<RealWordTestAnswer[]>([]);
  const [saved, setSaved] = useState<SavedResult>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const start = useCallback(async () => {
    setPhase("loading");
    setLevelIdx(0);
    setItemIdx(0);
    setAnswers([]);
    setSaved(null);
    try {
      const res = await fetch("/api/realword/level-test", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { test: RealWordTest };
      setTest(json.test);
      setPhase("question");
    } catch {
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    void start();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [start]);

  const item = test ? itemAt(test, levelIdx, itemIdx) : undefined;
  const last = answers[answers.length - 1];
  const level = REALWORD_TEST_LEVELS[levelIdx]!;

  const finish = useCallback(
    async (all: RealWordTestAnswer[]) => {
      setPhase("result");
      const ceiling = realWordTestCeiling(all);
      try {
        localStorage.setItem(
          REALWORD_LEVEL_TEST_LAST_KEY,
          JSON.stringify({ ceiling, target, at: new Date().toISOString() } satisfies RealWordLevelTestLast),
        );
      } catch {
        /* private mode */
      }
      if (ceiling && REALWORD_TEST_LEVELS.indexOf(levelForTarget(target)) <= REALWORD_TEST_LEVELS.indexOf(ceiling)) sfxCelebrate("lg");
      try {
        const res = await fetch("/api/realword/level-test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ target, answers: all }),
        });
        const json = (await res.json()) as { entries?: NotebookEntry[]; saved?: boolean };
        const entries = json.entries ?? [];
        if (json.saved) mergeNotebookEntriesLocal(entries);
        setSaved({ entries, saved: json.saved === true });
      } catch {
        setSaved({ entries: [], saved: false });
      }
    },
    [target],
  );

  /** Next word, next level, or the end. */
  const advance = useCallback(
    (all: RealWordTestAnswer[]) => {
      if (!test) return;
      if (itemIdx + 1 < test[level].length) {
        setItemIdx(itemIdx + 1);
        setPhase("question");
        return;
      }
      // all 5 right — level cleared
      if (levelIdx + 1 >= REALWORD_TEST_LEVELS.length) {
        void finish(all);
        return;
      }
      sfxCelebrate("md");
      setPhase("levelup");
      timer.current = setTimeout(() => {
        setLevelIdx(levelIdx + 1);
        setItemIdx(0);
        setPhase("question");
      }, 1400);
    },
    [test, itemIdx, levelIdx, level, finish],
  );

  const answer = (saidReal: boolean) => {
    if (!item || phase !== "question") return;
    const a: RealWordTestAnswer = { level: item.level, word: item.word, kind: item.kind, saidReal };
    const all = [...answers, a];
    setAnswers(all);
    if (!isRealWordTestAnswerRight(a)) {
      sfxWrong();
      setPhase("reveal");
      return;
    }
    sfxCorrect();
    if (item.kind === "real") {
      setPhase("reveal");
      timer.current = setTimeout(() => advance(all), 1100);
    } else {
      setPhase("followup");
    }
  };

  const followUp = (pick: "misspelled" | "nonword") => {
    if (!item || phase !== "followup") return;
    const all = answers.map((a, i) => (i === answers.length - 1 ? { ...a, followUp: pick } : a));
    setAnswers(all);
    if ((pick === "misspelled") === (item.kind === "misspelled")) sfxCorrect();
    else sfxWrong();
    setPhase("reveal");
  };

  if (phase === "loading") {
    return <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">กำลังสุ่มคำศัพท์…</div>;
  }
  if (phase === "error" || !test) {
    return (
      <div className="rounded-2xl bg-white p-10 text-center ring-1 ring-slate-200">
        <p className="text-sm font-bold text-slate-700">โหลดแบบทดสอบไม่สำเร็จ</p>
        <button type="button" onClick={() => void start()} className="mt-4 rounded-xl bg-[#004AAD] px-5 py-2 text-sm font-bold text-[#FFCC00]">
          ลองอีกครั้ง
        </button>
      </div>
    );
  }

  if (phase === "result") {
    return <Result answers={answers} target={target} saved={saved} onRetry={() => void start()} />;
  }

  const wrongNow = phase === "reveal" && last && !isRealWordTestAnswerRight(last);

  return (
    <div className="space-y-4">
      <LevelLadder levelIdx={levelIdx} itemIdx={phase === "levelup" ? REALWORD_TEST_PER_LEVEL : itemIdx} answeredThis={phase !== "question"} />

      <div className="rounded-3xl bg-amber-50 p-6 text-center ring-1 ring-amber-200 sm:p-8">
        {phase === "levelup" ? (
          <div className="py-8">
            <p className="text-5xl">🎉</p>
            <p className="mt-3 text-xl font-black text-slate-900">ผ่านระดับ {level} แล้ว!</p>
            <p className="mt-1 text-sm text-slate-600">ไปต่อระดับ {REALWORD_TEST_LEVELS[levelIdx + 1]} กันเลย</p>
          </div>
        ) : item ? (
          <>
            <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">
              ระดับ {level} · คำที่ {itemIdx + 1}/{test[level].length}
            </p>
            <p className="mt-1 text-sm font-bold text-slate-700">คำนี้มีอยู่จริงในภาษาอังกฤษไหม?</p>
            <p
              key={`${level}-${itemIdx}`}
              className={`mt-5 break-words text-4xl font-black tracking-wide sm:text-5xl ${
                wrongNow ? "text-rose-600" : phase === "reveal" || phase === "followup" ? "text-emerald-700" : "text-slate-900"
              }`}
            >
              {item.word}
            </p>

            {phase === "question" ? (
              <div className="mt-7 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => answer(true)}
                  className="rounded-2xl border-2 border-emerald-300 bg-white px-4 py-4 text-base font-black text-emerald-700 shadow-sm transition hover:bg-emerald-50 active:scale-[0.98]"
                >
                  ✅ มีคำนี้จริง
                </button>
                <button
                  type="button"
                  onClick={() => answer(false)}
                  className="rounded-2xl border-2 border-rose-300 bg-white px-4 py-4 text-base font-black text-rose-700 shadow-sm transition hover:bg-rose-50 active:scale-[0.98]"
                >
                  ❌ ไม่มีคำนี้
                </button>
              </div>
            ) : null}

            {phase === "followup" ? (
              <div className="mt-6">
                <p className="text-sm font-bold text-emerald-700">ถูกต้อง! คำนี้ไม่ใช่คำจริง 👍 แล้วมันคือแบบไหน?</p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => followUp("misspelled")}
                    className="rounded-2xl border border-slate-200 bg-white px-3 py-3.5 text-sm font-bold text-slate-800 shadow-sm hover:border-[#004AAD]"
                  >
                    ✏️ สะกดผิด
                    <span className="block text-[11px] font-medium text-slate-500">มีคำจริงที่คล้ายกัน</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => followUp("nonword")}
                    className="rounded-2xl border border-slate-200 bg-white px-3 py-3.5 text-sm font-bold text-slate-800 shadow-sm hover:border-[#004AAD]"
                  >
                    🚫 ไม่มีคำนี้เลย
                    <span className="block text-[11px] font-medium text-slate-500">คำที่แต่งขึ้นมา</span>
                  </button>
                </div>
              </div>
            ) : null}

            {phase === "reveal" && last ? (
              <Reveal item={item} last={last} onNext={() => (wrongNow ? void finish(answers) : advance(answers))} />
            ) : null}
          </>
        ) : null}
      </div>

      <p className="text-center text-xs text-slate-500">
        ตอบถูกครบ {REALWORD_TEST_PER_LEVEL} คำติดกัน = ผ่านระดับ · ตอบผิดเมื่อไหร่ แบบทดสอบจบและบอกระดับของคุณ
      </p>
    </div>
  );
}

function Reveal({ item, last, onNext }: { item: RealWordTestItem; last: RealWordTestAnswer; onNext: () => void }) {
  const right = isRealWordTestAnswerRight(last);
  if (right && item.kind === "real") {
    return (
      <p className="mt-6 text-sm font-bold text-emerald-700">
        ✅ ถูกต้อง! <span className="text-slate-800">{item.word}</span> = {item.th}
      </p>
    );
  }
  const followUpRight = last.followUp ? (last.followUp === "misspelled") === (item.kind === "misspelled") : null;
  return (
    <div className="mt-6 space-y-3">
      {!right ? <p className="text-base font-black text-rose-600">ยังไม่ใช่นะ</p> : null}
      {followUpRight != null ? (
        <p className={`text-sm font-bold ${followUpRight ? "text-emerald-700" : "text-amber-700"}`}>
          {followUpRight ? "✅ แยกถูกด้วย!" : "เกือบแล้ว —"}{" "}
          {item.kind === "misspelled" ? "คำนี้คือคำจริงที่สะกดผิด" : "คำนี้ไม่มีอยู่จริงเลย"}
        </p>
      ) : null}
      <div className="rounded-2xl bg-white px-4 py-3 text-left text-sm leading-6 text-slate-700 ring-1 ring-slate-200">
        {item.kind === "real" ? (
          <>
            <strong>{item.word}</strong> เป็นคำจริง แปลว่า <strong>{item.th}</strong>
          </>
        ) : item.kind === "misspelled" ? (
          <>
            <span className="text-rose-600 line-through">{item.word}</span> สะกดผิด · ที่ถูกคือ{" "}
            <strong className="text-emerald-700">{item.correct}</strong>
            {item.th ? <> = {item.th}</> : null}
          </>
        ) : (
          <>
            <strong>{item.word}</strong> ไม่มีในภาษาอังกฤษ — เป็นคำที่แต่งขึ้นให้ดูเหมือนคำจริง
          </>
        )}
      </div>
      <button
        type="button"
        onClick={onNext}
        className="w-full rounded-2xl bg-[#004AAD] px-5 py-3.5 text-base font-bold text-[#FFCC00] hover:opacity-90"
      >
        {right ? "คำต่อไป →" : "ดูผลระดับของฉัน →"}
      </button>
    </div>
  );
}

function LevelLadder({ levelIdx, itemIdx, answeredThis }: { levelIdx: number; itemIdx: number; answeredThis: boolean }) {
  return (
    <div className="grid grid-cols-6 gap-1.5">
      {REALWORD_TEST_LEVELS.map((lv, i) => {
        const done = i < levelIdx;
        const now = i === levelIdx;
        const filled = done ? REALWORD_TEST_PER_LEVEL : now ? itemIdx + (answeredThis && itemIdx < REALWORD_TEST_PER_LEVEL ? 1 : 0) : 0;
        return (
          <div
            key={lv}
            className={`rounded-xl px-1.5 py-2 text-center ring-1 ${
              done ? "bg-emerald-50 ring-emerald-200" : now ? "bg-[#004AAD] ring-[#004AAD]" : "bg-white ring-slate-200"
            }`}
          >
            <p className={`text-xs font-black ${now ? "text-[#FFCC00]" : done ? "text-emerald-700" : "text-slate-400"}`}>{lv}</p>
            <div className="mt-1 flex justify-center gap-0.5">
              {Array.from({ length: REALWORD_TEST_PER_LEVEL }, (_, k) => (
                <span
                  key={k}
                  className={`h-1.5 w-1.5 rounded-full ${
                    k < filled ? (now ? "bg-[#FFCC00]" : "bg-emerald-500") : now ? "bg-white/30" : "bg-slate-200"
                  }`}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Result({
  answers,
  target,
  saved,
  onRetry,
}: {
  answers: RealWordTestAnswer[];
  target: number;
  saved: SavedResult;
  onRetry: () => void;
}) {
  const ceiling = realWordTestCeiling(answers);
  const need = levelForTarget(target);
  const gap = REALWORD_TEST_LEVELS.indexOf(need) - (ceiling ? REALWORD_TEST_LEVELS.indexOf(ceiling) : -1);
  const missed = answers.filter((a) => !isRealWordTestAnswerRight(a));

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-gradient-to-br from-[#004AAD] to-[#1e63c9] p-6 text-center text-white sm:p-8">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#FFCC00]">ระดับคำศัพท์ของคุณ</p>
        <p className="mt-2 text-6xl font-black">{ceiling ?? "—"}</p>
        <p className="mt-2 text-lg font-bold">
          {ceiling ? <>คะแนน DET โดยประมาณ {REALWORD_LEVEL_SCORE_LABEL[ceiling]}</> : "ยังไม่ผ่านระดับ A1 (ต่ำกว่า 60)"}
        </p>
        <p className="mx-auto mt-3 max-w-md rounded-2xl bg-white/10 px-4 py-2.5 text-sm leading-6">
          {target > 0
            ? gap <= 0
              ? `🎉 ถึงเป้า ${target} แล้ว! คำศัพท์ระดับ ${need} คุณแยกออกได้สบาย`
              : `เป้าคุณ ${target} ต้องรู้คำระดับ ${need} · อีก ${gap} ระดับถึงเป้า — ทบทวนคำที่พลาดทุกวันนะ`
            : "เลือกเป้าคะแนนที่หน้า Real Word เพื่อเทียบกับเป้าของคุณ"}
        </p>
      </div>

      {missed.length > 0 ? (
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
          <p className="text-sm font-bold text-slate-900">คำที่พลาด</p>
          <ul className="mt-2 space-y-1 text-sm text-slate-700">
            {missed.map((a) => (
              <li key={a.word}>
                <strong>{a.word}</strong> ·{" "}
                {a.kind === "real" ? "เป็นคำจริง" : a.kind === "misspelled" ? "สะกดผิด" : "ไม่มีคำนี้"} (ระดับ {a.level})
              </li>
            ))}
          </ul>
          {saved == null ? (
            <p className="mt-3 text-xs text-slate-500">กำลังบันทึก…</p>
          ) : saved.entries.length > 0 ? (
            <div className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-100">
              <p className="font-bold">
                {saved.saved ? "📒 บันทึกลง “คำศัพท์ที่ต้องรู้” แล้ว" : "คำที่ควรจำ"}
              </p>
              <ul className="mt-1 space-y-0.5">
                {saved.entries.map((e) => (
                  <li key={e.id}>
                    <strong>{e.titleEn}</strong> = {e.titleTh}
                  </li>
                ))}
              </ul>
              {saved.saved ? (
                <p className="mt-2 text-xs">
                  จะมีแบบทดสอบสั้นๆ ทุกวันตอนเข้าหน้าฝึก ·{" "}
                  <Link href="/notebook?tab=target-vocab" className="font-bold text-[#004AAD] hover:underline">
                    ดูใน Notebook →
                  </Link>
                </p>
              ) : (
                <p className="mt-2 text-xs">เข้าสู่ระบบเพื่อเก็บคำเหล่านี้ไว้ทบทวนทุกวัน</p>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex gap-3">
        <Link
          href="/practice/literacy/real-word"
          className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-center text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          ← กลับหน้า Real Word
        </Link>
        <button type="button" onClick={onRetry} className="flex-[2] rounded-2xl bg-[#FFCC00] px-4 py-3 text-sm font-black text-[#004AAD]">
          ทำอีกครั้ง (สุ่มคำใหม่)
        </button>
      </div>

      <p className="text-center text-[11px] leading-5 text-slate-400">
        รายการคำศัพท์: CEFR-J Wordlist 1.5 (Tono Laboratory, Tokyo University of Foreign Studies) และ Octanove
        Vocabulary Profile C1/C2 (CC BY-SA 4.0)
      </p>
    </div>
  );
}
