"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  REALWORD_LEVEL_TEST_LAST_KEY,
  type RealWordLevelTestLast,
} from "@/components/realword/RealWordLevelTest";
import { DESIRED_SCORE_KEY } from "@/hooks/useTargetScore";
import { levelForTarget, REALWORD_LEVEL_SCORE_LABEL, REALWORD_TARGET_OPTIONS } from "@/lib/realword-level-test";

/**
 * Real Word hub: "แบบทดสอบวัดระดับคำศัพท์" — pick a desired score, then the adaptive test
 * finds the learner's vocabulary ceiling. Shows the last result.
 */
export function RealWordLevelTestPanel() {
  const [target, setTarget] = useState<number | null>(null);
  const [last, setLast] = useState<RealWordLevelTestLast | null>(null);

  useEffect(() => {
    try {
      const t = Number(localStorage.getItem(DESIRED_SCORE_KEY) ?? 0);
      if (t > 0) setTarget(REALWORD_TARGET_OPTIONS.find((o) => o.level === levelForTarget(t))?.score ?? null);
      const raw = localStorage.getItem(REALWORD_LEVEL_TEST_LAST_KEY);
      if (raw) setLast(JSON.parse(raw) as RealWordLevelTestLast);
    } catch {
      /* private mode */
    }
  }, []);

  const choose = (score: number) => {
    setTarget(score);
    try {
      localStorage.setItem(DESIRED_SCORE_KEY, String(score));
    } catch {
      /* private mode */
    }
  };

  return (
    <section className="rounded-3xl bg-gradient-to-br from-amber-50 via-white to-sky-50 p-5 ring-1 ring-amber-200 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">ใหม่ · Adaptive</p>
          <h2 className="text-xl font-black text-slate-900">🎯 แบบทดสอบวัดระดับคำศัพท์</h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600">
            เริ่มจากระดับ A1 ไล่ขึ้นไปถึง C2 · ตอบถูก 5 คำติดกันขึ้นระดับถัดไป · ระบบบอกเพดานระดับและคะแนนโดยประมาณ
            แล้วเก็บคำที่พลาดลง Notebook ให้ทบทวนทุกวัน
          </p>
        </div>
        {last ? (
          <div className="rounded-2xl bg-white px-4 py-2 text-center ring-1 ring-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">ครั้งล่าสุด</p>
            <p className="text-lg font-black text-[#004AAD]">{last.ceiling ?? "—"}</p>
            <p className="text-[11px] text-slate-500">{last.ceiling ? REALWORD_LEVEL_SCORE_LABEL[last.ceiling] : "ต่ำกว่า 60"}</p>
          </div>
        ) : null}
      </div>

      <p className="mt-4 text-sm font-bold text-slate-800">เป้าคะแนนที่อยากได้</p>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {REALWORD_TARGET_OPTIONS.map((o) => {
          const on = target === o.score;
          return (
            <button
              key={o.level}
              type="button"
              onClick={() => choose(o.score)}
              aria-pressed={on}
              className={`rounded-2xl border px-2 py-2.5 text-center transition ${
                on ? "border-[#004AAD] bg-[#004AAD] text-white" : "border-slate-200 bg-white text-slate-800 hover:border-[#004AAD]"
              }`}
            >
              <span className={`block text-base font-black ${on ? "text-[#FFCC00]" : ""}`}>{o.label}</span>
              <span className={`block text-[11px] font-bold ${on ? "text-white/80" : "text-slate-500"}`}>ระดับ {o.level}</span>
            </button>
          );
        })}
      </div>

      <Link
        href={target ? `/practice/literacy/real-word/level-test?target=${target}` : "#"}
        aria-disabled={!target}
        onClick={(e) => {
          if (!target) e.preventDefault();
        }}
        className={`mt-4 block rounded-2xl px-5 py-3.5 text-center text-base font-black transition ${
          target ? "bg-[#004AAD] text-[#FFCC00] hover:opacity-90" : "cursor-not-allowed bg-slate-200 text-slate-400"
        }`}
      >
        {target ? "เริ่มทดสอบ (สุ่มคำใหม่ทุกครั้ง) →" : "เลือกเป้าคะแนนก่อนเริ่ม"}
      </Link>
      <p className="mt-2 text-center text-[11px] text-slate-400">
        คำศัพท์จาก CEFR-J Wordlist (TUFS) และ Octanove Vocabulary Profile C1/C2 (CC BY-SA 4.0) · รวมกว่า 5,600 คำ
      </p>
    </section>
  );
}
