import { NextResponse } from "next/server";

import { logApiUsageEvent } from "@/lib/api-usage-log";
import { DICTATION_VOCAB } from "@/lib/dictation-vocab-data";
import {
  dictationVocabEntryId,
  isVocabCefr,
  MAX_VOCAB_PER_ANSWER,
  missedVocabWords,
  targetVocabDeck,
  VOCAB_CEFR_SCORE,
  type DictationVocabWord,
} from "@/lib/dictation-vocab";
import { HEAVY_GEMINI_FALLBACK_MODEL } from "@/lib/gemini-text-models";
import { readGeminiUsageFromResponse } from "@/lib/gemini-usage-metadata";
import { getRequestAuthUser } from "@/lib/supabase-request-client";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

/** Words added to the bank after the data file was built, glossed once per server instance. */
const lateGloss = new Map<string, readonly [string, string]>();

async function glossUnknownWords(
  words: string[],
  sentence: string,
  userId: string | null,
): Promise<void> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || words.length === 0) return;
  // Flash-Lite: a learner is waiting on the report, and a short gloss doesn't need the big model.
  const model = HEAVY_GEMINI_FALLBACK_MODEL;
  const prompt = [
    "Thai learners preparing for the Duolingo English Test missed these words in this sentence:",
    JSON.stringify(sentence),
    "For each word give: th = ONE short Thai meaning as used in the sentence (1–4 Thai words, no English, no parentheses);",
    'cefr = its CEFR level (A1–C2), or "X" for names and non-words.',
    'Return JSON only: {"word": {"th": "...", "cefr": "..."}}.',
    JSON.stringify(words),
  ].join("\n");
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return;
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const usage = readGeminiUsageFromResponse(json, model);
    if (usage) {
      await logApiUsageEvent({
        userId,
        operation: "dictation_vocab_gloss",
        provider: "gemini",
        model,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        meta: { words: words.length },
      }).catch(() => undefined);
    }
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "{}";
    const got = JSON.parse(text) as Record<string, { th?: string; cefr?: string }>;
    for (const w of words) {
      const v = got[w];
      const cefr = String(v?.cefr ?? "").toUpperCase().trim();
      const th = String(v?.th ?? "").replace(/\s*\([^)]*\)\s*/g, " ").trim();
      lateGloss.set(w, [isVocabCefr(cefr) ? th : "", cefr || "X"]);
    }
  } catch {
    /* the report still shows the mistakes; this word just isn't saved */
  }
}

type SavedPayload = {
  userNote?: string;
  wordInfo?: { missCount?: number };
};

/**
 * Listen & Type → the words the learner most likely doesn't know, with a Thai meaning and
 * the DET score each belongs to. Signed-in learners get them saved to their notebook
 * ("คำศัพท์ที่ต้องรู้") right away — the same card is updated if the word is missed again.
 *
 * Body: { expected: string, typed: string }. Works with the web cookie or the app's Bearer token;
 * signed-out learners still get the words back (saved: false).
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { expected?: unknown; typed?: unknown } | null;
  const expected = typeof body?.expected === "string" ? body.expected.slice(0, 600) : "";
  const typed = typeof body?.typed === "string" ? body.typed.slice(0, 600) : "";
  if (!expected.trim()) return NextResponse.json({ error: "expected is required" }, { status: 400, headers: NO_STORE });

  const { supabase, user } = await getRequestAuthUser(req);

  const missed = missedVocabWords(expected, typed);
  const heardAsOf = new Map(missed.map((m) => [m.word, m.heardAs]));
  const candidates = missed.map((m) => m.word);
  const unknown = candidates.filter((w) => !DICTATION_VOCAB[w] && !lateGloss.has(w)).slice(0, 8);
  await glossUnknownWords(unknown, expected, user?.id ?? null);

  const known: DictationVocabWord[] = [];
  for (const w of candidates) {
    const entry = DICTATION_VOCAB[w] ?? lateGloss.get(w);
    if (!entry) continue;
    const [th, cefr] = entry;
    if (!th || !isVocabCefr(cefr)) continue; // A1, names, unknown
    known.push({ word: w, th, cefr, score: VOCAB_CEFR_SCORE[cefr], heardAs: heardAsOf.get(w) ?? "" });
  }
  // The harder the word, the likelier it is new to them ("spectacular" before "climbed");
  // the sort is stable, so equal levels keep the misheard-before-skipped order.
  const words = known.sort((a, b) => b.score - a.score).slice(0, MAX_VOCAB_PER_ANSWER);

  // Earlier saves of the same words (keeps the learner's own note and the miss count).
  const ids = words.map((w) => dictationVocabEntryId(w.word));
  const prevById = new Map<string, SavedPayload>();
  if (user && ids.length > 0) {
    const { data: existing } = await supabase
      .from("notebook_sync")
      .select("client_entry_id,payload")
      .eq("user_id", user.id)
      .in("client_entry_id", ids);
    for (const r of (existing ?? []) as { client_entry_id: string; payload: unknown }[]) {
      prevById.set(r.client_entry_id, (r.payload ?? {}) as SavedPayload);
    }
  }

  const now = new Date().toISOString();
  const entries = words.map((w) => {
    const id = dictationVocabEntryId(w.word);
    const prev = prevById.get(id);
    return {
      id,
      source: "dictation" as const,
      categoryIds: ["all", "vocabulary", "target-vocab"],
      titleEn: w.word,
      titleTh: w.th,
      bodyEn: `${w.cefr} word · needed for ${w.score}+`,
      bodyTh: `คำระดับ ${w.cefr} — ควรรู้ถ้าอยากได้ ${w.score} ขึ้นไป`,
      excerpt: expected,
      userNote: prev?.userNote ?? "",
      // Missing it again brings the word back into review; the newer time wins the
      // notebook's local/server merge.
      mastered: false,
      createdAt: now,
      updatedAt: now,
      wordInfo: {
        cefr: w.cefr,
        score: w.score,
        missCount: (prev?.wordInfo?.missCount ?? 0) + 1,
        heardAs: w.heardAs,
      },
    };
  });

  let saved = false;
  if (user && entries.length > 0) {
    const { error } = await supabase.from("notebook_sync").upsert(
      entries.map((payload) => ({ user_id: user.id, client_entry_id: payload.id, updated_at: now, payload })),
      { onConflict: "user_id,client_entry_id" },
    );
    if (error) console.error("[dictation/vocab] notebook upsert", error.message);
    else saved = true;
  }

  return NextResponse.json({ words, entries, saved }, { headers: NO_STORE });
}

type StoredWord = {
  id: string;
  titleEn?: string;
  titleTh?: string;
  categoryIds?: string[];
  mastered?: boolean;
  createdAt?: string;
  wordInfo?: { cefr?: string; score?: number; missCount?: number; heardAs?: string; lastOkDay?: string };
};

/** Random A2–B2 meanings for wrong choices, so a small deck still gets 4 options. */
function distractorMeanings(n: number): string[] {
  const pool = Object.values(DICTATION_VOCAB).filter(([th, cefr]) => th && (cefr === "A2" || cefr === "B1" || cefr === "B2"));
  const out = new Set<string>();
  for (let i = 0; i < n * 4 && out.size < n && pool.length > 0; i++) {
    out.add(pool[Math.floor(Math.random() * pool.length)]![0]);
  }
  return [...out];
}

async function latestTarget(
  supabase: Awaited<ReturnType<typeof getRequestAuthUser>>["supabase"],
  userId: string,
): Promise<number | null> {
  const { data } = await supabase
    .from("mock_fixed_results")
    .select("target_total")
    .eq("user_id", userId)
    .gt("target_total", 0)
    .order("created_at", { ascending: false })
    .limit(1);
  const t = Number((data?.[0] as { target_total?: number } | undefined)?.target_total ?? 0);
  return t > 0 ? Math.round(t) : null;
}

/**
 * The signed-in learner's words-to-know still in review, most urgent first (for the app's
 * daily review — the website reads its notebook directly), their target score, and some
 * wrong-choice meanings.
 */
export async function GET(req: Request) {
  const { supabase, user } = await getRequestAuthUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });

  const [{ data }, target] = await Promise.all([
    supabase
      .from("notebook_sync")
      .select("payload")
      .eq("user_id", user.id)
      .like("client_entry_id", "dictation-vocab-%"),
    latestTarget(supabase, user.id),
  ]);
  const stored = (data ?? [])
    .map((r: { payload: unknown }) => r.payload as StoredWord)
    .filter((p) => p && typeof p.id === "string" && typeof p.titleEn === "string" && isVocabCefr(p.wordInfo?.cefr))
    .map((p) => ({
      id: p.id,
      word: p.titleEn!,
      th: p.titleTh ?? "",
      categoryIds: p.categoryIds ?? [],
      mastered: p.mastered === true,
      createdAt: p.createdAt ?? "",
      wordInfo: {
        cefr: p.wordInfo!.cefr as string,
        score: Number(p.wordInfo!.score ?? 0),
        missCount: Number(p.wordInfo!.missCount ?? 1),
        heardAs: p.wordInfo!.heardAs ?? "",
        lastOkDay: p.wordInfo!.lastOkDay,
      },
    }));
  const deck = targetVocabDeck(stored, target).map((w) => ({
    id: w.id,
    word: w.word,
    th: w.th,
    cefr: w.wordInfo.cefr,
    score: w.wordInfo.score,
    missCount: w.wordInfo.missCount,
    lastOkDay: w.wordInfo.lastOkDay ?? null,
  }));
  return NextResponse.json({ target, words: deck, distractors: distractorMeanings(12) }, { headers: NO_STORE });
}

/**
 * A first-try correct review of one saved word. Body: { id, day } — `day` is the learner's
 * local yyyy-mm-dd. Correct on two different days masters the word (same rule as the website).
 */
export async function PATCH(req: Request) {
  const { supabase, user } = await getRequestAuthUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  const body = (await req.json().catch(() => null)) as { id?: unknown; day?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  const day = typeof body?.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : "";
  if (!id.startsWith("dictation-vocab-") || !day) {
    return NextResponse.json({ error: "id and day are required" }, { status: 400, headers: NO_STORE });
  }
  const { data } = await supabase
    .from("notebook_sync")
    .select("payload")
    .eq("user_id", user.id)
    .eq("client_entry_id", id)
    .maybeSingle();
  const payload = (data?.payload ?? null) as (StoredWord & Record<string, unknown>) | null;
  if (!payload?.wordInfo) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_STORE });

  const now = new Date().toISOString();
  const prevDay = payload.wordInfo.lastOkDay;
  const next =
    prevDay && prevDay !== day
      ? { ...payload, mastered: true, updatedAt: now }
      : { ...payload, wordInfo: { ...payload.wordInfo, lastOkDay: day }, updatedAt: now };
  const { error } = await supabase
    .from("notebook_sync")
    .update({ payload: next, updated_at: now })
    .eq("user_id", user.id)
    .eq("client_entry_id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE });
  return NextResponse.json({ mastered: next.mastered === true }, { headers: NO_STORE });
}
