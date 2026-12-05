/**
 * Real Word level test — shared rules (client + server, no word data here).
 *
 * The learner climbs from A1: 5 words per level, all 5 right → next level; the first wrong
 * answer ends the test. Their ceiling is the highest level they cleared, and each level maps
 * to a DET score (English Plan's scale: A1 ≈ 60 · A2 ≈ 80 · B1 ≈ 100 · B2 ≈ 125 · C1 ≈ 130 · C2 140+).
 *
 * About half the words are real. Of the fakes, 80% are misspelled real words ("acheive") and
 * 20% don't exist at all ("plimster"); after a correct "not a word" the learner also says which.
 */

export const REALWORD_TEST_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type RealWordTestLevel = (typeof REALWORD_TEST_LEVELS)[number];

/** Words per level; all of them right in a row clears the level. */
export const REALWORD_TEST_PER_LEVEL = 5;
/** Share of fakes that are misspellings (the rest don't exist). */
export const REALWORD_TEST_MISSPELLED_SHARE = 0.8;

/** DET score a learner who clears this level is at. */
export const REALWORD_LEVEL_SCORE: Record<RealWordTestLevel, number> = {
  A1: 60,
  A2: 80,
  B1: 100,
  B2: 125,
  C1: 130,
  C2: 140,
};

/** How the score reads on screen. */
export const REALWORD_LEVEL_SCORE_LABEL: Record<RealWordTestLevel, string> = {
  A1: "≈ 60",
  A2: "≈ 80",
  B1: "≈ 100",
  B2: "≈ 125",
  C1: "≈ 130–135",
  C2: "140+",
};

/** The desired-score choices, one per level. */
export const REALWORD_TARGET_OPTIONS = REALWORD_TEST_LEVELS.map((level) => ({
  level,
  score: REALWORD_LEVEL_SCORE[level],
  label: REALWORD_LEVEL_SCORE_LABEL[level],
}));

export type RealWordTestKind = "real" | "misspelled" | "nonword";

export type RealWordTestItem = {
  level: RealWordTestLevel;
  /** What the learner sees. */
  word: string;
  kind: RealWordTestKind;
  /** The real word: itself when real, the right spelling when misspelled, "" when it doesn't exist. */
  correct: string;
  /** Thai meaning of `correct` ("" for a non-word). */
  th: string;
};

export type RealWordTest = Record<RealWordTestLevel, RealWordTestItem[]>;

/** One answered word. `followUp` is the unscored "misspelled or doesn't exist?" pick after a right "not a word". */
export type RealWordTestAnswer = {
  level: RealWordTestLevel;
  word: string;
  kind: RealWordTestKind;
  saidReal: boolean;
  followUp?: "misspelled" | "nonword";
};

export function isRealWordTestLevel(x: unknown): x is RealWordTestLevel {
  return typeof x === "string" && (REALWORD_TEST_LEVELS as readonly string[]).includes(x);
}

export function isRealWordTestAnswerRight(a: Pick<RealWordTestAnswer, "kind" | "saidReal">): boolean {
  return a.saidReal === (a.kind === "real");
}

/** Highest level whose 5 words were all answered right, or null when A1 wasn't cleared. */
export function realWordTestCeiling(answers: RealWordTestAnswer[]): RealWordTestLevel | null {
  let ceiling: RealWordTestLevel | null = null;
  for (const level of REALWORD_TEST_LEVELS) {
    const mine = answers.filter((a) => a.level === level);
    if (mine.length < REALWORD_TEST_PER_LEVEL || !mine.every(isRealWordTestAnswerRight)) break;
    ceiling = level;
  }
  return ceiling;
}

/** The level a target score needs (the highest level whose score is at or below it). */
export function levelForTarget(target: number): RealWordTestLevel {
  let out: RealWordTestLevel = "A1";
  for (const level of REALWORD_TEST_LEVELS) if (REALWORD_LEVEL_SCORE[level] <= target) out = level;
  return out;
}
