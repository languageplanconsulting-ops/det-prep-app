"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CelebrateMascot } from "@/components/ui/CelebrateMascot";
import { CoachBubble } from "@/components/ui/CoachBubble";
import { staggerIn } from "@/components/ui/StaggerIn";
import { sfxCelebrate, sfxTransition } from "@/lib/exam-sfx";
import { useEffectiveTier } from "@/hooks/useEffectiveTier";
import { DICTATION_SET_COUNT } from "@/lib/dictation-constants";
import {
  buildRedeemSlots,
  dictationScoreFromDiff,
  diffDictationChars,
  mergeRedeemAnswers,
  type CharDisplaySegment,
  type RedeemSlot,
} from "@/lib/dictation-diff";
import {
  classifyDictationMistakes,
  groupDictationMistakes,
  type DictationMistake,
} from "@/lib/dictation-mistakes";
import { DictationHabitsPanel } from "@/components/dictation/DictationHabitsPanel";
import { DictationVocabCard } from "@/components/dictation/DictationVocabCard";
import type { DictationDifficulty, DictationRoundNum } from "@/types/dictation";

/** One item in the "what you typed" comparison line. */
type WordSeg =
  | { kind: "ok"; text: string } // user typed this word and it matches an expected word
  | { kind: "wrong"; text: string } // user typed this word but it doesn't match (mistyped/extra)
  | { kind: "missing"; text: string }; // expected word the user did not type

/**
 * Word-level alignment via LCS. Returns:
 *  - `expected`: each expected word + whether the learner got it (for the "missed" list)
 *  - `display`: the learner's OWN words in reading order, with mistyped/extra words
 *    flagged and any missing expected words inserted — so the comparison shows what
 *    was actually typed, not the answer key.
 */
function alignWords(expected: string, user: string): {
  expected: Array<{ word: string; ok: boolean }>;
  display: WordSeg[];
} {
  // Dictation policy: the comma is the ONE punctuation mark that counts (full stops,
  // apostrophes, etc. are ignored). So strip every mark EXCEPT the comma, and split
  // commas out as their own tokens — that way a missing/extra comma shows up as its
  // own red item in the word diff instead of vanishing into the attached word.
  const norm = (w: string) => w.toLowerCase().replace(/[.!?;:"']/g, "");
  const splitTokens = (s: string) =>
    s
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((w) => w.split(/(,)/).filter(Boolean));
  const eRaw = splitTokens(expected);
  const uRaw = splitTokens(user);
  const eN = eRaw.map(norm);
  const uN = uRaw.map(norm);
  const m = eN.length;
  const n = uN.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = eN[i] === uN[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const matched = new Set<number>();
  const display: WordSeg[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (eN[i] === uN[j]) {
      matched.add(i);
      display.push({ kind: "ok", text: uRaw[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      // expected word the learner skipped
      display.push({ kind: "missing", text: eRaw[i] });
      i++;
    } else {
      // learner typed a word that isn't in the answer (mistyped or extra)
      display.push({ kind: "wrong", text: uRaw[j] });
      j++;
    }
  }
  for (; i < m; i++) display.push({ kind: "missing", text: eRaw[i] });
  for (; j < n; j++) display.push({ kind: "wrong", text: uRaw[j] });

  return {
    expected: eRaw.map((word, idx) => ({ word, ok: matched.has(idx) })),
    display,
  };
}

function CharLine({ segments }: { segments: CharDisplaySegment[] }) {
  return (
    <p
      className="ep-stat min-w-0 max-w-full text-base leading-relaxed tracking-tight sm:text-lg [overflow-wrap:anywhere] [word-break:break-word]"
      aria-label="Your attempt compared to the answer key"
    >
      {segments.map((seg, i) => {
        if (seg.kind === "match" && seg.ch != null) {
          return (
            <span key={i} className="rounded-sm bg-emerald-100 px-0.5 text-emerald-900">
              {seg.ch === " " ? "\u00a0" : seg.ch}
            </span>
          );
        }
        if (seg.kind === "wrong" && seg.ch != null) {
          return (
            <span key={i} className="rounded-sm bg-red-200 px-0.5 text-red-900">
              {seg.ch === " " ? "\u00a0" : seg.ch}
            </span>
          );
        }
        const ec = seg.expectedCh ?? "";
        const isSpace = ec === " ";
        return (
          <span
            key={i}
            className="inline-block max-w-full min-h-[1.1em] min-w-[0.35em] border-b-2 border-red-600 bg-red-50 px-0.5 align-baseline text-red-700"
            title={isSpace ? "Missing space" : `Missing: ${ec}`}
          >
            {isSpace ? "\u00a0" : "·"}
          </span>
        );
      })}
    </p>
  );
}

/** "reviewed → review" — what the sentence had vs what was typed. */
function MistakePair({ mistake }: { mistake: DictationMistake }) {
  return (
    <span className="mr-3 inline-block">
      {mistake.expected ? (
        <span className="font-semibold text-emerald-700">{mistake.expected}</span>
      ) : (
        <span className="text-slate-400">(ไม่มี)</span>
      )}
      <span className="mx-1 text-slate-400">→</span>
      {mistake.typed ? (
        <span className="text-rose-600 line-through decoration-rose-300">{mistake.typed}</span>
      ) : (
        <span className="text-rose-500">(ไม่ได้พิมพ์)</span>
      )}
    </span>
  );
}

function countInputSlots(slots: RedeemSlot[]): number {
  return slots.filter((s) => s.type === "input").length;
}

function inputSlotIndexBefore(slots: RedeemSlot[], idx: number): number {
  return slots.slice(0, idx).filter((s) => s.type === "input").length;
}

function RedeemRow({
  slot,
  value,
  onChange,
}: {
  slot: Extract<RedeemSlot, { type: "input" }>;
  value: string;
  onChange: (v: string) => void;
}) {
  const wch = Math.max(slot.expected.length, 2);
  const peek = slot.expected.replace(/\s/g, "·");
  const ariaHint = slot.isPunctuation
    ? `Type this punctuation: ${slot.expected}`
    : slot.isWhitespace
      ? "Type the missing space or spaces here (use the space bar)."
      : slot.hintLetter
        ? `Retype this word. Hint: it starts with the letter ${slot.hintLetter}.`
        : "Retype the missing or incorrect word.";

  return (
    <span className="mx-0.5 inline-flex max-w-full flex-col gap-0.5 align-baseline">
      {slot.isPunctuation ? (
        <span className="text-[10px] font-bold leading-tight text-ep-blue">
          Punctuation:{" "}
          <kbd className="rounded border border-black/20 bg-white px-1.5 py-0.5 font-mono text-xs text-neutral-900">
            {peek || "—"}
          </kbd>
        </span>
      ) : null}
      {slot.isWhitespace ? (
        <span className="text-[10px] font-bold leading-tight text-neutral-600">
          Space between words (press Space)
        </span>
      ) : null}
      {!slot.isPunctuation && !slot.isWhitespace && slot.hintLetter ? (
        <span className="text-[10px] font-semibold leading-tight text-neutral-600">
          Hint: starts with <span className="font-mono text-neutral-900">{slot.hintLetter}</span>
        </span>
      ) : null}
      {!slot.isPunctuation && !slot.isWhitespace && !slot.hintLetter ? (
        <span className="text-[10px] font-semibold leading-tight text-neutral-600">
          Retype this part
        </span>
      ) : null}
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        title={`Expected: ${peek}`}
        style={{ width: `min(100%, ${wch + 2}ch)` }}
        className="max-w-full min-w-[2.5rem] border-b-4 border-black bg-ep-yellow/15 px-1 py-0.5 font-mono text-sm font-semibold text-neutral-900 outline-none focus:bg-ep-yellow/40"
        aria-label={ariaHint}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
      />
    </span>
  );
}

export function DictationReport({
  expected,
  userText,
  maxScore,
  round,
  difficulty,
  setNumber,
  onPracticeAgain,
  onFixSubmit,
  inRunner = false,
  firstTry = true,
}: {
  expected: string;
  userText: string;
  maxScore: number;
  round: DictationRoundNum;
  difficulty: DictationDifficulty;
  setNumber: number;
  onPracticeAgain: () => void;
  onFixSubmit: (merged: string, newScore: number) => void;
  /** True when embedded in a daily/timed runner — hide the report's own
   * "next set" link so only the runner's "ต่อไป" bar advances the queue. */
  inRunner?: boolean;
  /** False after a corrected resubmit — its missed words were already saved from the first try. */
  firstTry?: boolean;
}) {
  const { isAdmin, previewEligible } = useEffectiveTier();
  const soft = true;
  const [showFix, setShowFix] = useState(false);
  const [redeemDismissed, setRedeemDismissed] = useState(false);
  const [fixValues, setFixValues] = useState<string[]>([]);
  const nextSetHref =
    setNumber < DICTATION_SET_COUNT
      ? `/practice/literacy/dictation/round/${round}/${difficulty}/${setNumber + 1}`
      : null;

  useEffect(() => {
    sfxCelebrate("md");
  }, []);

  const charDiff = useMemo(() => diffDictationChars(expected, userText), [expected, userText]);
  const score = useMemo(
    () => dictationScoreFromDiff(charDiff.correctChars, charDiff.totalChars, maxScore),
    [charDiff.correctChars, charDiff.totalChars, maxScore],
  );

  const redeem = useMemo(() => buildRedeemSlots(expected, userText), [expected, userText]);
  const inputCount = countInputSlots(redeem.slots);

  const align = useMemo(() => alignWords(expected, userText), [expected, userText]);
  const words = align.expected;
  const missed = words.filter((w) => !w.ok);
  const correctWords = words.length - missed.length;

  const mistakeGroups = useMemo(
    () => groupDictationMistakes(classifyDictationMistakes(expected, userText)),
    [expected, userText],
  );
  const mistakeCount = mistakeGroups.reduce((n, g) => n + g.items.length, 0);
  const topHabit = mistakeGroups.find((g) => g.info.habit);

  const showRedeem = inputCount > 0 && !redeemDismissed;

  const setFixAt = (inputIdx: number, v: string) => {
    setFixValues((prev) => {
      const next = [...prev];
      next[inputIdx] = v;
      return next;
    });
  };

  useEffect(() => {
    setFixValues((prev) => {
      if (prev.length === inputCount) return prev;
      return Array.from({ length: inputCount }, (_, i) => prev[i] ?? "");
    });
  }, [inputCount]);

  const handleSubmitFix = () => {
    const merged = mergeRedeemAnswers(redeem.slots, fixValues);
    const d = diffDictationChars(expected, merged);
    const newScore = dictationScoreFromDiff(d.correctChars, d.totalChars, maxScore);
    onFixSubmit(merged, newScore);
  };

  const handleGiveUp = () => {
    setRedeemDismissed(true);
  };

  const reopenRedeem = () => {
    setFixValues(Array.from({ length: inputCount }, () => ""));
    setRedeemDismissed(false);
  };

  if (soft) {
    // ── Plan A (clear comparison) + optional Plan B (guided fix) — admins only ──
    return (
      <div className="min-w-0 max-w-full space-y-4">
        <CelebrateMascot
          title={missed.length === 0 ? "เป๊ะเลย! 🎉" : "ทำได้ดีมาก!"}
        />

        {/* score */}
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <div className="text-center">
                <p className="text-3xl sm:text-4xl font-bold leading-none text-[#004AAD]">{Math.round(score)}</p>
                <p className="text-xs text-slate-500">/ {maxScore}</p>
              </div>
              <div>
                <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
                  {missed.length === 0 ? "เยี่ยมมาก! 🎉" : "ฝึกต่ออีกนิด"}
                </span>
                <p className="mt-1 text-xs text-slate-500">
                  ถูก {correctWords} จาก {words.length} คำ
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onPracticeAgain}
              className="rounded-xl bg-[#004AAD] px-5 py-2.5 text-sm font-bold text-[#FFCC00] hover:opacity-90"
            >
              ↻ ลองอีกครั้ง
            </button>
          </div>
        </div>

        {/* correct answer + word diff */}
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            ✅ เฉลยที่ถูกต้อง
          </p>
          <p className="rounded-xl bg-emerald-50 p-4 text-lg leading-8 text-slate-900 ring-1 ring-emerald-200 [overflow-wrap:anywhere]">
            {expected}
          </p>

          <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            ✏️ เทียบกับที่คุณพิมพ์
          </p>
          <p className="rounded-xl bg-white p-4 text-lg leading-9 ring-1 ring-slate-200 [overflow-wrap:anywhere]">
            {align.display.map((seg, idx) => {
              if (seg.kind === "ok") {
                return (
                  <span key={idx} className="text-slate-900">
                    {seg.text}{" "}
                  </span>
                );
              }
              if (seg.kind === "wrong") {
                return (
                  <span
                    key={idx}
                    className="mx-0.5 rounded bg-rose-100 px-1 text-rose-700 line-through"
                  >
                    {seg.text}{" "}
                  </span>
                );
              }
              // missing expected word — show what should have been typed
              return (
                <span
                  key={idx}
                  className="mx-0.5 rounded border border-dashed border-rose-300 bg-rose-50 px-1 text-rose-600"
                  title="คำที่ขาดไป"
                >
                  {seg.text}{" "}
                </span>
              );
            })}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            <span className="text-rose-600 line-through">ขีดฆ่า</span> = คำที่พิมพ์ผิด ·{" "}
            <span className="rounded border border-dashed border-rose-300 px-1">กรอบประ</span> = คำที่ขาดไป
          </p>
        </div>

        {/* what kind of mistakes — grouped so a learner sees the pattern, not just red words */}
        {mistakeGroups.length > 0 ? (
          <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              🔎 พลาดแบบไหนบ้าง ({mistakeCount} จุด)
            </p>
            <ul className="space-y-3">
              {mistakeGroups.map((g, idx) => {
                const stagger = staggerIn(idx);
                const showTip = g.info.habit && idx < 2;
                return (
                  <li key={g.category} className={stagger.className} style={stagger.style}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          g.info.habit ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {g.info.labelTh} ×{g.items.length}
                      </span>
                      <span className="text-sm text-slate-700 [overflow-wrap:anywhere]">
                        {g.items.slice(0, 4).map((m, i) => (
                          <MistakePair key={i} mistake={m} />
                        ))}
                        {g.items.length > 4 ? (
                          <span className="text-xs text-slate-400"> …อีก {g.items.length - 4}</span>
                        ) : null}
                      </span>
                    </div>
                    {showTip ? <p className="mt-1 text-xs leading-5 text-slate-500">💡 {g.info.tipTh}</p> : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <DictationVocabCard expected={expected} typed={userText} save={firstTry} />

        <DictationHabitsPanel />

        <CoachBubble>
          {missed.length === 0 ? (
            <>เป๊ะเลย! คุณพิมพ์ตรงกับที่ได้ยินทุกคำ ลองด่านที่ยากขึ้นเพื่อฝึกต่อได้เลย 🎉</>
          ) : topHabit ? (
            <>
              {missed.length <= 3 ? `ใกล้ครบแล้ว พลาดแค่ ${missed.length} คำ` : "ไม่เป็นไรเลย ค่อย ๆ เก็บทีละจุด"} —
              ข้อนี้จุดที่ควรแก้ก่อนคือ <strong>{topHabit.info.labelTh}</strong> ลองฟังซ้ำแล้วเทียบกับจุดที่ไฮไลต์ด้านบนดูนะ
            </>
          ) : missed.length <= 3 ? (
            <>
              ใกล้ครบแล้ว พลาดแค่ {missed.length} คำ — ลองฟังซ้ำแล้วเทียบกับคำที่ไฮไลต์สีแดงด้านบนดูนะ
            </>
          ) : (
            <>
              ไม่เป็นไรเลย ทุกคนต้องฟังหลายรอบกว่าจะจับได้ครบ — ลองฟังทีละประโยคสั้นๆ แล้วพิมพ์ตามทันที
              ฟังให้จบประโยคก่อนพิมพ์ จะช่วยให้จับ <strong>-ed ท้ายคำ</strong> และ <strong>comma</strong>{" "}
              ได้แม่นขึ้น
            </>
          )}
        </CoachBubble>

        {/* actions: retry + optional guided fix (Plan B reuses redeem logic) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onPracticeAgain}
            className="rounded-xl bg-[#004AAD] px-5 py-2.5 text-sm font-bold text-[#FFCC00] hover:opacity-90"
          >
            ↻ ลองอีกครั้ง
          </button>
          {inputCount > 0 && !showFix ? (
            <button
              type="button"
              onClick={() => setShowFix(true)}
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
            >
              ✍️ แก้ทีละจุดเพื่อเพิ่มคะแนน
            </button>
          ) : null}
          {!inRunner && nextSetHref ? (
            <Link
              href={nextSetHref}
              onClick={() => sfxTransition()}
              className="rounded-xl bg-ep-blue px-5 py-2.5 text-sm font-bold text-white hover:opacity-90"
            >
              ข้อถัดไป →
            </Link>
          ) : null}
        </div>

        {showFix && inputCount > 0 ? (
          <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[#004AAD]">
              แก้ทีละจุด
            </p>
            <p className="mb-3 text-xs text-slate-500">
              กล่องเหลือง = จุดที่ต้องแก้ · ป้ายบอกว่าต้องพิมพ์อะไร (คำ / เว้นวรรค / เครื่องหมาย)
            </p>
            <div className="max-w-full overflow-x-auto rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <div className="flex flex-wrap items-end gap-x-1 gap-y-2 font-mono text-base leading-relaxed">
                {redeem.slots.map((slot, idx) => {
                  if (slot.type === "locked") {
                    return (
                      <span
                        key={idx}
                        className="mx-0.5 rounded bg-emerald-100 px-0.5 font-semibold text-emerald-900"
                      >
                        {slot.text}
                      </span>
                    );
                  }
                  const inputPos = inputSlotIndexBefore(redeem.slots, idx);
                  return (
                    <RedeemRow
                      key={idx}
                      slot={slot}
                      value={fixValues[inputPos] ?? ""}
                      onChange={(v) => setFixAt(inputPos, v)}
                    />
                  );
                })}
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleSubmitFix}
                className="rounded-xl bg-[#004AAD] px-5 py-2.5 text-sm font-bold text-[#FFCC00] hover:opacity-90"
              >
                ส่งการแก้ไข
              </button>
              <button
                type="button"
                onClick={() => setShowFix(false)}
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50"
              >
                ปิด
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <div className="ep-brutal min-w-0 max-w-full rounded-sm border-4 border-black bg-white p-4 shadow-[4px_4px_0_0_#000] sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b-4 border-black pb-4">
          <div className="min-w-0">
            <p className="ep-stat text-xs font-bold uppercase tracking-widest text-ep-blue">Report</p>
            <p className="mt-1 text-3xl font-black text-neutral-900">
              Score{" "}
              <span className="text-ep-blue">
                {score}/{maxScore}
              </span>
            </p>
            <p className="ep-stat mt-1 text-xs text-neutral-500">
              Correct characters ÷ answer length × level max. Capitalization and full stops are ignored;
              commas must match.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={onPracticeAgain}
              className="border-4 border-black bg-white px-4 py-2 text-sm font-bold shadow-[4px_4px_0_0_#000] hover:bg-neutral-50"
            >
              Practice again
            </button>
          </div>
        </div>

        <div className="mt-6 min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-neutral-600">Your attempt</p>
          <div className="mt-2 min-w-0 max-w-full overflow-x-auto rounded-sm border-2 border-neutral-200 bg-neutral-50/90 p-3 [-webkit-overflow-scrolling:touch]">
            <CharLine segments={charDiff.segments} />
          </div>
        </div>

        {inputCount > 0 ? (
          <div className="mt-6 min-w-0 border-t-4 border-dashed border-neutral-300 pt-6">
            <p className="text-xs font-bold uppercase tracking-wide text-ep-blue">Redeem your score</p>
            <p className="ep-stat mt-1 text-xs text-neutral-600">
              Green text is already correct. Yellow boxes are only what needs fixing — each label says what to
              type (word hint, space, or punctuation mark).
            </p>

            {showRedeem ? (
              <>
                <div className="mt-4 min-w-0 max-w-full overflow-x-auto rounded-sm border-2 border-black/10 bg-white p-3 [-webkit-overflow-scrolling:touch]">
                  <div className="flex min-w-0 flex-wrap items-end gap-x-1 gap-y-2 font-mono text-base leading-relaxed">
                    {redeem.slots.map((slot, idx) => {
                      if (slot.type === "locked") {
                        return (
                          <span
                            key={idx}
                            className="mx-0.5 rounded-sm bg-emerald-100 px-0.5 font-semibold text-emerald-900"
                          >
                            {slot.text}
                          </span>
                        );
                      }
                      const inputPos = inputSlotIndexBefore(redeem.slots, idx);
                      return (
                        <RedeemRow
                          key={idx}
                          slot={slot}
                          value={fixValues[inputPos] ?? ""}
                          onChange={(v) => setFixAt(inputPos, v)}
                        />
                      );
                    })}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSubmitFix}
                    className="border-4 border-black bg-ep-blue px-4 py-2 text-sm font-black uppercase tracking-wide text-white shadow-[4px_4px_0_0_#000] hover:translate-x-px hover:translate-y-px hover:shadow-none"
                  >
                    Submit fixes
                  </button>
                  <button
                    type="button"
                    onClick={handleGiveUp}
                    className="border-4 border-dashed border-black bg-neutral-100 px-4 py-2 text-sm font-bold text-neutral-700 shadow-[2px_2px_0_0_#000] hover:bg-neutral-200"
                  >
                    I gave up
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-neutral-600">
                Redeem form hidden. Compare with the answer key below, or try again when you are ready.
                <button
                  type="button"
                  onClick={reopenRedeem}
                  className="ml-2 font-bold text-ep-blue underline underline-offset-2 hover:text-ep-blue/80"
                >
                  Show redeem again
                </button>
              </p>
            )}
          </div>
        ) : null}
      </div>

      <div className="ep-brutal min-w-0 max-w-full rounded-sm border-4 border-ep-blue bg-ep-yellow/10 p-4 shadow-[4px_4px_0_0_#004aad]">
        <p className="text-xs font-bold uppercase tracking-wide text-ep-blue">Answer key</p>
        <p className="ep-stat mt-2 break-words text-sm text-neutral-800 [overflow-wrap:anywhere]">{expected}</p>
      </div>
    </div>
  );
}
