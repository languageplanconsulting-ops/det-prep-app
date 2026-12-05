import "server-only";

import { REALWORD_CEFR_BANK } from "@/lib/realword-cefr-data";
import {
  REALWORD_TEST_LEVELS,
  REALWORD_TEST_MISSPELLED_SHARE,
  REALWORD_TEST_PER_LEVEL,
  type RealWordTest,
  type RealWordTestItem,
  type RealWordTestLevel,
} from "@/lib/realword-level-test";

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

/**
 * A fresh random test: 5 words per level, 2–3 of them real; each fake is a misspelling 80%
 * of the time and a word that doesn't exist otherwise. A word never shows up twice, and a
 * misspelling never appears next to its own correct word.
 */
export function buildRealWordLevelTest(): RealWordTest {
  const test = {} as RealWordTest;
  const used = new Set<string>();
  for (const level of REALWORD_TEST_LEVELS) {
    const bank = REALWORD_CEFR_BANK[level];
    const meaning = new Map(bank.real.map(([w, th]) => [w, th]));
    const nReal = Math.random() < 0.5 ? 2 : 3;
    const kinds = Array.from({ length: REALWORD_TEST_PER_LEVEL }, (_, i) =>
      i < nReal ? "real" : Math.random() < REALWORD_TEST_MISSPELLED_SHARE ? "misspelled" : "nonword",
    ).sort(() => Math.random() - 0.5);

    const items: RealWordTestItem[] = [];
    for (const kind of kinds) {
      for (let tries = 0; tries < 50; tries++) {
        let item: RealWordTestItem | null = null;
        if (kind === "real" && bank.real.length > 0) {
          const [word, th] = pick(bank.real);
          item = { level, word, kind, correct: word, th };
        } else if (kind === "misspelled" && bank.misspelled.length > 0) {
          const [fake, correct] = pick(bank.misspelled);
          item = { level, word: fake, kind, correct, th: meaning.get(correct) ?? "" };
        } else if (bank.nonwords.length > 0) {
          item = { level, word: pick(bank.nonwords), kind: "nonword", correct: "", th: "" };
        }
        if (!item) break;
        if (used.has(item.word) || (item.correct && used.has(item.correct))) continue;
        used.add(item.word);
        if (item.correct) used.add(item.correct);
        items.push(item);
        break;
      }
    }
    test[level] = items;
  }
  return test;
}

type BankWord = { level: RealWordTestLevel; correct: string; th: string; pos: string; misspelling: string };

let lookup: { real: Map<string, BankWord>; misspelled: Map<string, BankWord> } | null = null;

/** The bank indexed by what the learner saw — so a result is checked against the bank, not the client. */
export function realWordBankLookup() {
  if (lookup) return lookup;
  const real = new Map<string, BankWord>();
  const misspelled = new Map<string, BankWord>();
  for (const level of REALWORD_TEST_LEVELS) {
    const bank = REALWORD_CEFR_BANK[level];
    const fakeOf = new Map(bank.misspelled.map(([fake, correct]) => [correct, fake]));
    for (const [word, th, pos] of bank.real) {
      real.set(word, { level, correct: word, th, pos, misspelling: fakeOf.get(word) ?? "" });
    }
    for (const [fake, correct] of bank.misspelled) {
      const r = real.get(correct);
      if (r) misspelled.set(fake, { ...r, misspelling: fake });
    }
  }
  lookup = { real, misspelled };
  return lookup;
}
