"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { useEffectiveTier } from "@/hooks/useEffectiveTier";
import type { ClassVocabTask } from "@/lib/class-vocab/data";
import { suggestClassVocab, usesClassWord } from "@/lib/class-vocab/match";

/**
 * "Words from class" — the Fast Track vocabulary that fits THIS prompt, with the
 * lesson each group was taught in.
 *
 * Practice screens pass the live `answer` so a word ticks itself off as it is
 * used; report screens pass the submitted text to show what was used and what is
 * worth trying next time.
 *
 * VIP / Fast Track only, because the lesson links open the course. Everyone else
 * sees nothing here — the pattern panels already carry the locked teaser.
 */
export function ClassVocabPanel({
  task,
  prompt,
  context,
  answer = "",
  variant = "practice",
  compact = false,
  className = "",
}: {
  task: ClassVocabTask;
  prompt: string;
  context?: string;
  answer?: string;
  variant?: "practice" | "report";
  /** Beside a typing box: hide the Thai meanings until asked, so the box stays on screen on a phone. */
  compact?: boolean;
  className?: string;
}) {
  const { effectiveTier } = useEffectiveTier();
  const canSee = effectiveTier === "vip";
  const [open, setOpen] = useState(true);
  const [showThai, setShowThai] = useState(!compact);
  const [activeId, setActiveId] = useState<string | null>(null);

  const suggestions = useMemo(
    () => (canSee ? suggestClassVocab({ task, prompt, context }) : []),
    [canSee, task, prompt, context],
  );
  const used = useMemo(() => {
    const words = suggestions.flatMap((s) => s.set.words);
    return new Set(words.filter((w) => usesClassWord(answer, w)).map((w) => w.w));
  }, [suggestions, answer]);

  if (suggestions.length === 0) return null;

  const isReport = variant === "report";
  // One group at a time: two stacked lists push the answer box off a phone screen.
  const active = suggestions.find((s) => s.set.id === activeId) ?? suggestions[0]!;

  return (
    <section
      aria-label="คำศัพท์จากคลาส"
      className={`rounded-2xl border border-[#004AAD]/20 bg-[#F5F8FF] ${className}`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3.5 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-800">📚 คำจากคลาสพี่ดอยที่ใช้กับโจทย์นี้ได้</span>
          <span className="mt-0.5 block text-xs text-slate-500">
            {isReport
              ? used.size > 0
                ? `คุณใช้ไปแล้ว ${used.size} คำ ครั้งหน้าลองหยิบคำที่เหลือมาใช้`
                : "ครั้งนี้ยังไม่ได้ใช้ ลองหยิบไปใช้ครั้งหน้าสัก 2–3 คำ"
              : task === "write"
                ? "ลองใช้สัก 2–3 คำ พิมพ์แล้วคำนั้นจะขึ้น ✓"
                : "ลองใช้สัก 2–3 คำในคำตอบของคุณ"}
          </span>
        </span>
        <span aria-hidden className={`text-[#004AAD] transition-transform ${open ? "rotate-180" : ""}`}>
          ▾
        </span>
      </button>

      {open ? (
        <div className="border-t border-[#004AAD]/10 px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {suggestions.map(({ set }) => {
              const selected = set.id === active.set.id;
              return (
                <button
                  key={set.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveId(set.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                    selected
                      ? "bg-[#004AAD] text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-[#004AAD]"
                  }`}
                >
                  {set.icon} {set.topicTh}
                </button>
              );
            })}
            {compact ? (
              <button
                type="button"
                onClick={() => setShowThai((v) => !v)}
                className="ml-auto py-1.5 text-xs font-semibold text-[#004AAD] underline underline-offset-2"
              >
                {showThai ? "ซ่อนคำแปล" : "ดูคำแปล"}
              </button>
            ) : null}
          </div>

          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {active.set.words.map((word) => {
              const done = used.has(word.w);
              return (
                <li
                  key={word.w}
                  className={`rounded-lg border px-2 py-1 text-xs ${
                    done ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"
                  }`}
                >
                  {done ? (
                    <span className="font-bold text-emerald-700">
                      ✓<span className="sr-only"> ใช้แล้ว</span>{" "}
                    </span>
                  ) : null}
                  <span className="font-semibold text-slate-800">{word.w}</span>
                  {showThai ? <span className="text-slate-500"> · {word.th}</span> : null}
                </li>
              );
            })}
          </ul>

          {/* New tab: opening a lesson must never throw away a half-written answer. */}
          <Link
            href={active.href}
            target="_blank"
            rel="noopener"
            className="mt-3 flex items-center gap-2.5 rounded-lg border border-[#004AAD]/15 bg-white px-3 py-2 hover:border-[#004AAD]"
          >
            <span aria-hidden className="text-xs text-[#004AAD]">
              ▶
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] text-slate-500">คำชุดนี้อยู่ในบท {active.lesson.chapter}</span>
              <span className="block text-xs font-bold text-[#004AAD]">{active.lesson.title}</span>
            </span>
            <span className="shrink-0 text-xs font-bold text-[#004AAD] underline underline-offset-2">เปิดบทเรียน</span>
          </Link>
        </div>
      ) : null}
    </section>
  );
}
