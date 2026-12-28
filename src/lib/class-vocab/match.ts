import {
  CLASS_COURSE_PATH,
  CLASS_LESSONS,
  CLASS_VOCAB_FALLBACK,
  CLASS_VOCAB_SETS,
  type ClassLesson,
  type ClassVocabSet,
  type ClassVocabTask,
  type ClassWord,
} from "./data";

export type ClassVocabSuggestion = {
  set: ClassVocabSet;
  lesson: ClassLesson;
  href: string;
};

export function classLessonHref(lesson: ClassLesson): string {
  return `${CLASS_COURSE_PATH}?lesson=${lesson.id}`;
}

function toSuggestion(set: ClassVocabSet): ClassVocabSuggestion {
  const lesson = CLASS_LESSONS[set.lesson];
  return { set, lesson, href: classLessonHref(lesson) };
}

const OPINION_PROMPT = /^\s*(should|is|are|do|does)\b|\b(agree|in your opinion|do you (think|believe))\b/i;

function distinctHits(text: string, re: RegExp | undefined): number {
  if (!re) return 0;
  const hits = text.match(new RegExp(re.source, "gi")) ?? [];
  return new Set(hits.map((h) => h.toLowerCase())).size;
}

/**
 * The class word groups that fit this prompt, best first.
 *
 * `prompt` is the question the learner answers and counts most; `context` is
 * anything around it (topic title). Keeping them apart matters: a topic titled
 * "Education & Learning" can hold a question that is really about a person.
 */
export function suggestClassVocab({
  prompt,
  context = "",
  task,
  limit = 2,
}: {
  prompt: string;
  context?: string;
  task: ClassVocabTask;
  limit?: number;
}): ClassVocabSuggestion[] {
  const ranked = CLASS_VOCAB_SETS.map((set, order) => {
    const rank = set.tasks.indexOf(task);
    if (rank < 0) return null;
    const strong = distinctHits(prompt, set.strong) * 4 + distinctHits(context, set.strong) * 3;
    const weak = Math.min(2, distinctHits(prompt, set.weak));
    const score = strong + weak;
    if (score === 0) return null;
    // A group written for this very task wins a tie against a borrowed one.
    return { set, strong, score: score + (rank === 0 ? 1.5 : 0), order };
  }).filter((r): r is NonNullable<typeof r> => r !== null);

  // Weak hits alone ("people", "home") are too loose to sit beside a real match.
  const pool = ranked.some((r) => r.strong > 0) ? ranked.filter((r) => r.strong > 0) : ranked;
  pool.sort((a, b) => b.score - a.score || a.order - b.order);

  const picked = pool.slice(0, limit).map((r) => toSuggestion(r.set));

  // "Should…? / Do you agree…?" essays always have room for the opinion phrases,
  // whatever the topic is — so they fill a free slot rather than compete for one.
  if (task === "write" && picked.length > 0 && picked.length < limit && OPINION_PROMPT.test(prompt)) {
    const opinion = CLASS_VOCAB_SETS.find((s) => s.id === "essay-society");
    if (opinion && !picked.some((p) => p.set.id === opinion.id)) picked.push(toSuggestion(opinion));
  }
  return picked.length > 0 ? picked : [toSuggestion(CLASS_VOCAB_FALLBACK[task])];
}

/**
 * Rounds 1–3 essays put the real question in the title ("Should fast food be
 * banned in schools?") and a paraphrase in the prompt; round 4 has a short label
 * for a title and the question in the prompt. Match on whichever is the question.
 */
export function writingVocabInput(topic: { titleEn: string; promptEn: string }): {
  prompt: string;
  context: string;
} {
  return topic.titleEn.includes("?")
    ? { prompt: topic.titleEn, context: "" }
    : { prompt: topic.promptEn, context: topic.titleEn };
}

const ANY_PERSON = "(?:my|your|his|her|its|our|their|one's|the|a|an|me|you|him|us|them|\\w+self|\\w+selves)";
const FLEX_TOKENS = new Set(["my", "your", "their", "myself", "someone", "me", "a", "the"]);

/** Verbs in the word list whose other forms aren't just the word plus an ending. */
const IRREGULAR: Record<string, string> = {
  arise: "arise|arises|arose|arisen|arising",
  come: "come|comes|came|coming",
  deal: "deal|deals|dealt|dealing",
  drive: "drive|drives|drove|driven|driving",
  feel: "feel|feels|felt|feeling",
  get: "get|gets|got|gotten|getting",
  give: "give|gives|gave|given|giving",
  hold: "hold|holds|held|holding",
  keep: "keep|keeps|kept|keeping",
  lead: "lead|leads|led|leading",
  make: "make|makes|made|making",
  pay: "pay|pays|paid|paying",
  set: "set|sets|setting",
  step: "step|steps|stepped|stepping",
  take: "take|takes|took|taken|taking",
  teach: "teach|teaches|taught|teaching",
};

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** One word, allowing the endings a learner would naturally add. */
function tokenPattern(token: string): string {
  if (FLEX_TOKENS.has(token)) return ANY_PERSON;
  if (token === "be") return "(?:be|is|are|am|was|were|been|being)";
  if (IRREGULAR[token]) return `(?:${IRREGULAR[token]})`;
  if (token.length < 4 || /[^a-z]/.test(token)) return escapeRe(token);
  if (token.endsWith("e")) return `${escapeRe(token.slice(0, -1))}(?:e|es|ed|ing)`;
  if (/[^aeiou]y$/.test(token)) return `${escapeRe(token.slice(0, -1))}(?:y|ies|ied|ying)`;
  return `${escapeRe(token)}(?:s|es|ed|ing)?`;
}

function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[,.;:!?"“”()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function usesClassWord(answer: string, word: ClassWord): boolean {
  const text = normalise(answer);
  if (!text) return false;
  return [word.w, ...(word.also ?? [])].some((form) => {
    const body = normalise(form).split(" ").map(tokenPattern).join("\\s+");
    return new RegExp(`(?:^|[^a-z'-])${body}(?![a-z'-])`, "i").test(text);
  });
}
