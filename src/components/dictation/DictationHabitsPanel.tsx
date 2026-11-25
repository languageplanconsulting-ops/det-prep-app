"use client";

import { useEffect, useState } from "react";

import type { DictationHabit } from "@/lib/dictation-mistakes";
import { waitForDictationAttemptSync } from "@/lib/dictation-storage";

/** Below this many analysed answers a "habit" is just noise. */
const MIN_ANSWERS = 5;

type HabitsResponse = { window: number; answersAnalysed: number; habits: DictationHabit[] };

/**
 * "Your most frequent dictation mistakes" — the learner's top recurring
 * patterns (missing -ed, commas, …) across their latest practice + mock answers.
 */
export function DictationHabitsPanel({ className = "" }: { className?: string }) {
  const [data, setData] = useState<HabitsResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        // Include the answer the learner just submitted.
        await waitForDictationAttemptSync();
        const res = await fetch("/api/dictation/habits", { credentials: "include", cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as HabitsResponse;
        if (alive) setData(json);
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (failed) return null;

  if (!data) {
    return (
      <div className={`rounded-2xl bg-white p-5 ring-1 ring-slate-200 ${className}`}>
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">📈 นิสัยที่พลาดบ่อยของคุณ</p>
        <div className="mt-3 h-3 w-2/3 animate-pulse rounded bg-slate-100" />
        <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-slate-100" />
      </div>
    );
  }

  return (
    <div className={`rounded-2xl bg-white p-5 ring-1 ring-slate-200 ${className}`}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">📈 นิสัยที่พลาดบ่อยของคุณ</p>
      {data.answersAnalysed < MIN_ANSWERS ? (
        <p className="mt-2 text-sm text-slate-600">
          ทำ dictation อีก {MIN_ANSWERS - data.answersAnalysed} ข้อ ระบบจะสรุปให้ว่าคุณพลาดแบบไหนบ่อยที่สุด
        </p>
      ) : data.habits.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">
          จาก {data.answersAnalysed} ข้อล่าสุด ยังไม่เจอจุดที่พลาดซ้ำ ๆ — เก่งมาก! 🎉
        </p>
      ) : (
        <>
          <p className="mt-1 text-xs text-slate-400">จาก {data.answersAnalysed} ข้อล่าสุด (ฝึก + mock)</p>
          <ol className="mt-3 space-y-3">
            {data.habits.map((h, i) => (
              <li key={h.category} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#004AAD] text-xs font-bold text-[#FFCC00]">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {h.labelTh}{" "}
                    <span className="font-normal text-slate-500">
                      · {h.answers} จาก {data.answersAnalysed} ข้อ
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 [overflow-wrap:anywhere]">
                    {h.examples.map((ex, j) => (
                      <span key={j} className="mr-3 inline-block">
                        <span className="font-semibold text-emerald-700">{ex.expected || "(ไม่มี)"}</span>
                        <span className="mx-1 text-slate-400">→</span>
                        <span className="text-rose-600">{ex.typed || "(ไม่ได้พิมพ์)"}</span>
                      </span>
                    ))}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">💡 {h.tipTh}</p>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
