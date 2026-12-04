"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { browserSpeak } from "@/lib/browser-tts";
import type { DictationVocabWord } from "@/lib/dictation-vocab";
import { mergeNotebookEntriesLocal } from "@/lib/notebook-storage";
import type { NotebookEntry } from "@/types/writing";

type VocabResponse = { words: DictationVocabWord[]; entries: NotebookEntry[]; saved: boolean };

/**
 * "คำที่ควรรู้จากข้อนี้" — words the learner didn't catch (allergic → "logicd") with their Thai
 * meaning and the score they belong to. The server saves them to the notebook's
 * "คำศัพท์ที่ต้องรู้" area; they are merged into this browser's notebook straight away too.
 *
 * `save` is false after a corrected resubmit — those words were already saved from the first try.
 */
export function DictationVocabCard({
  expected,
  typed,
  save = true,
}: {
  expected: string;
  typed: string;
  save?: boolean;
}) {
  const [data, setData] = useState<VocabResponse | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (!save || sent.current) return;
    sent.current = true; // once per answer, even under StrictMode's double effect
    void (async () => {
      try {
        const res = await fetch("/api/dictation/vocab", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ expected, typed }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as VocabResponse;
        mergeNotebookEntriesLocal(json.entries ?? []);
        setData(json);
      } catch {
        /* the mistakes card above still helps */
      }
    })();
  }, [expected, typed, save]);

  if (!data || data.words.length === 0) return null;

  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-emerald-200">
      <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">📚 คำที่ควรรู้จากข้อนี้</p>
      <ul className="mt-3 space-y-2.5">
        {data.words.map((w) => (
          <li key={w.word} className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => browserSpeak(w.word, { rate: 0.85 })}
              aria-label={`ฟังเสียงคำว่า ${w.word}`}
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm ring-1 ring-emerald-200 hover:bg-emerald-100"
            >
              🔊
            </button>
            <div className="min-w-0">
              <p className="text-base">
                <span className="font-bold text-slate-900">{w.word}</span>
                <span className="mx-1.5 text-slate-400">=</span>
                <span className="font-semibold text-emerald-800">{w.th}</span>
              </p>
              <p className="text-xs text-slate-500">
                คำระดับ {w.cefr} · ควรรู้ถ้าอยากได้ {w.score}+
                {w.heardAs ? <> · คุณพิมพ์ว่า &ldquo;{w.heardAs}&rdquo;</> : <> · คุณไม่ได้พิมพ์คำนี้</>}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-slate-500">
        {data.saved ? "✓ บันทึกลงสมุดแล้ว ระบบจะชวนทบทวนทุกวัน · " : "เก็บไว้ในเครื่องนี้แล้ว (เข้าสู่ระบบเพื่อเก็บถาวร) · "}
        <Link href="/notebook?tab=target-vocab" className="font-bold text-[#004AAD] hover:underline">
          ดูคำศัพท์ที่ต้องรู้ →
        </Link>
      </p>
    </div>
  );
}
