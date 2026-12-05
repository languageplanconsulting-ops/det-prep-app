import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { dictationVocabEntryId, VOCAB_CEFR_SCORE, type VocabCefr } from "@/lib/dictation-vocab";
import { VOCAB_MISSPELLING } from "@/lib/vocab-misspellings-data";

/** A word to save to the notebook's "คำศัพท์ที่ต้องรู้". */
export type WordToKnow = {
  word: string;
  th: string;
  cefr: VocabCefr;
  source: "dictation" | "real-word";
  /** Listen & Type: what they typed instead. */
  heardAs?: string;
  /** Real Word: the misspelling they took for a real word (else one is looked up for the daily review). */
  misspelling?: string;
  /** Example line shown on the card (the Listen & Type sentence). */
  excerpt?: string;
};

type SavedPayload = {
  userNote?: string;
  excerpt?: string;
  wordInfo?: { missCount?: number; heardAs?: string; misspelling?: string };
};

/** Notebook card for a word (same id whichever exercise it came from, so a word has one card). */
export function wordToKnowEntry(w: WordToKnow, prev: SavedPayload | undefined, now: string) {
  const score = VOCAB_CEFR_SCORE[w.cefr];
  return {
    id: dictationVocabEntryId(w.word),
    source: w.source,
    categoryIds: ["all", "vocabulary", "target-vocab"],
    titleEn: w.word,
    titleTh: w.th,
    bodyEn: `${w.cefr} word · needed for ${score}+`,
    bodyTh: `คำระดับ ${w.cefr} — ควรรู้ถ้าอยากได้ ${score} ขึ้นไป`,
    excerpt: w.excerpt || prev?.excerpt || "",
    userNote: prev?.userNote ?? "",
    // Missing it again brings the word back into review; the newer time wins the notebook's local/server merge.
    mastered: false,
    createdAt: now,
    updatedAt: now,
    wordInfo: {
      cefr: w.cefr,
      score,
      missCount: (prev?.wordInfo?.missCount ?? 0) + 1,
      heardAs: w.heardAs ?? prev?.wordInfo?.heardAs ?? "",
      misspelling: w.misspelling || VOCAB_MISSPELLING[w.word] || prev?.wordInfo?.misspelling || "",
    },
  };
}

/**
 * Builds the cards and, for a signed-in learner, upserts them into notebook_sync
 * (keeping their own note, example line and miss count from an earlier save).
 */
export async function saveWordsToKnow(
  supabase: SupabaseClient,
  userId: string | null,
  words: WordToKnow[],
): Promise<{ entries: ReturnType<typeof wordToKnowEntry>[]; saved: boolean }> {
  const ids = words.map((w) => dictationVocabEntryId(w.word));
  const prevById = new Map<string, SavedPayload>();
  if (userId && ids.length > 0) {
    const { data } = await supabase
      .from("notebook_sync")
      .select("client_entry_id,payload")
      .eq("user_id", userId)
      .in("client_entry_id", ids);
    for (const r of (data ?? []) as { client_entry_id: string; payload: unknown }[]) {
      prevById.set(r.client_entry_id, (r.payload ?? {}) as SavedPayload);
    }
  }

  const now = new Date().toISOString();
  const entries = words.map((w) => wordToKnowEntry(w, prevById.get(dictationVocabEntryId(w.word)), now));
  if (!userId || entries.length === 0) return { entries, saved: false };

  const { error } = await supabase.from("notebook_sync").upsert(
    entries.map((payload) => ({ user_id: userId, client_entry_id: payload.id, updated_at: now, payload })),
    { onConflict: "user_id,client_entry_id" },
  );
  if (error) {
    console.error("[vocab-notebook] upsert", error.message);
    return { entries, saved: false };
  }
  return { entries, saved: true };
}
