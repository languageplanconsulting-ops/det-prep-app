/**
 * Listen & Type → "words you need to know".
 *
 * When a learner types something else for a word (allergic → "logicd"), hears it as a
 * sound-alike, or skips it, that word is probably not in their vocabulary yet. Those
 * words — not spelling slips or grammar endings, which mean they knew the word — are
 * saved to the notebook with a Thai meaning and the DET score the word belongs to.
 *
 * Pure module: shared by the API route and the website report.
 */

import { classifyDictationMistakes, type DictationMistakeCategory } from "./dictation-mistakes";

/**
 * A word's CEFR level → the DET score it belongs to — English Plan's scale, the same one the
 * Real Word level test reports (A1 ≈ 60 · A2 ≈ 80 · B1 ≈ 100 · B2 ≈ 125 · C1 ≈ 130 · C2 140+).
 * A1 words are never saved.
 */
export const VOCAB_CEFR_SCORE = { A2: 80, B1: 100, B2: 125, C1: 130, C2: 140 } as const;
export type VocabCefr = keyof typeof VOCAB_CEFR_SCORE;

export function isVocabCefr(x: unknown): x is VocabCefr {
  return typeof x === "string" && x in VOCAB_CEFR_SCORE;
}

/** Most words saved from one answer — a learner who gave up halfway shouldn't get 10 cards. */
export const MAX_VOCAB_PER_ANSWER = 4;

/** Words a learner can't "not know" in a useful way: grammar words, pronouns, numbers. */
const FUNCTION_WORDS = new Set(
  (
    "a an the and or but so if then than that this these those there here it its is am are was were be been being " +
    "do does did done have has had having will would shall should can could may might must to of in on at by for " +
    "from with without into onto over under up down out off about as not no yes i me my mine you your yours he him " +
    "his she her hers we us our ours they them their theirs what which who whom whose when where why how all any " +
    "some each every both either neither one two three four five six seven eight nine ten very too also just only " +
    "dont doesnt didnt cant couldnt wont wouldnt isnt arent wasnt werent im ive id youre theyre weve hes shes its"
  ).split(" "),
);

/** Mistake kinds that mean "didn't recognise the word" (in priority order). */
const VOCAB_SIGNALS: DictationMistakeCategory[] = ["wrong_word", "sounds_like", "missing_word", "chunk"];

/** Key used for a word everywhere (data file, notebook id): lowercase, no apostrophes or hyphens. */
export function vocabKey(word: string): string {
  return String(word ?? "")
    .toLowerCase()
    .replace(/[’'-]/g, "")
    .replace(/[^a-z]/g, "");
}

/**
 * Words in `expected` the learner most likely didn't know, best signal first.
 * Function words and 1–2 letter words are left out; the caller still drops
 * anything whose level is unknown or A1.
 */
export function missedVocabWords(expected: string, typed: string): MissedWord[] {
  if (!String(typed ?? "").trim()) return []; // skipped the item — no signal about any word
  const mistakes = classifyDictationMistakes(expected, typed);
  const out: MissedWord[] = [];
  for (const kind of VOCAB_SIGNALS) {
    for (const m of mistakes) {
      if (m.category !== kind) continue;
      const parts = m.expected.split(/\s+/);
      for (const w of parts) {
        const k = vocabKey(w);
        if (k.length < 3 || FUNCTION_WORDS.has(k) || out.some((o) => o.word === k)) continue;
        out.push({ word: k, heardAs: parts.length === 1 ? m.typed : "" });
      }
    }
  }
  return out;
}

/** A word the learner missed, and what they typed in its place ("" when they skipped it). */
export type MissedWord = { word: string; heardAs: string };

/** Shape of a saved word, as the API returns it. */
export type DictationVocabWord = {
  word: string;
  th: string;
  cefr: VocabCefr;
  /** DET score this word belongs to (A2 80 · B1 100 · B2 125 · C1 130 · C2 140). */
  score: number;
  /** What the learner typed instead ("logicd"), or "" when they skipped it. */
  heardAs: string;
};

/** Stable notebook id: missing the same word twice updates one card instead of adding a second. */
export function dictationVocabEntryId(word: string): string {
  return `dictation-vocab-${vocabKey(word)}`;
}

/** The sentence with the word marked, for the card's example line. */
export function exampleWithWord(sentence: string, word: string): string {
  const k = vocabKey(word);
  return String(sentence ?? "")
    .split(/(\s+)/)
    .map((tok) => (vocabKey(tok) === k ? `**${tok.replace(/[.,!?;:]+$/, "")}**${tok.match(/[.,!?;:]+$/)?.[0] ?? ""}` : tok))
    .join("");
}

// ---------------------------------------------------------------- notebook deck

type DeckEntry = {
  categoryIds: string[];
  mastered?: boolean;
  createdAt: string;
  wordInfo?: { score: number; missCount: number };
};

/** Category id of the notebook's "คำศัพท์ที่ต้องรู้" area (same as NOTEBOOK_BUILTIN.targetVocab). */
export const TARGET_VOCAB_CATEGORY = "target-vocab";

/** True when the word's level is at or below the learner's target — they need it for that score. */
export function isNeededForTarget(e: Pick<DeckEntry, "wordInfo">, target: number | null): boolean {
  return target == null || (e.wordInfo?.score ?? 0) <= target;
}

/**
 * The learner's words-to-know still in review, most urgent first: words their target needs,
 * then the ones they've missed most often, then the newest.
 */
export function targetVocabDeck<T extends DeckEntry>(entries: T[], target: number | null): T[] {
  return entries
    .filter((e) => e.categoryIds.includes(TARGET_VOCAB_CATEGORY) && !e.mastered)
    .sort(
      (a, b) =>
        Number(!isNeededForTarget(a, target)) - Number(!isNeededForTarget(b, target)) ||
        (b.wordInfo?.missCount ?? 1) - (a.wordInfo?.missCount ?? 1) ||
        (a.createdAt < b.createdAt ? 1 : -1),
    );
}
