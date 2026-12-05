export type WritingHighlightType =
  | "grammar"
  | "vocabulary"
  | "coherence"
  | "task";

/** Up to three short follow-up prompts after the main writing task (DET-style). */
export interface WritingFollowUpPrompt {
  promptEn: string;
  promptTh: string;
}

export interface WritingTopic {
  id: string;
  titleEn: string;
  titleTh: string;
  promptEn: string;
  promptTh: string;
  /** Optional 1–3 follow-up questions answered after the main essay. */
  followUps?: WritingFollowUpPrompt[];
  /** Hub round 1–5 (no difficulty band for writing). Defaults to 1 if omitted. */
  round?: 1 | 2 | 3 | 4 | 5;
  /** @deprecated Optional tag only; not used for routing. */
  difficulty?: "easy" | "medium" | "hard";
}

export interface BilingualLine {
  en: string;
  th: string;
}

export interface CriterionBreakdownPoint extends BilingualLine {
  id: string;
  excerpt?: string;
  /** Concrete fix or better wording (speaking/photo reports from AI). */
  suggestionEn?: string;
  suggestionTh?: string;
  /** Grammar-only: short name of the grammar rule this fix is about
   *  (e.g. "การใช้ if I were") — leads the card so the learner knows
   *  which rule to revise before reading the explanation. */
  topicEn?: string;
  topicTh?: string;
}

/** One model sentence the learner could have said to close the gap to 100%. */
export interface CriterionPerfectExample {
  id: string;
  en: string;
  th: string;
}

/**
 * "What is still missing to reach 100%" for a criterion scored below 100.
 * Absent when the criterion already scored 100.
 */
export interface CriterionToPerfect {
  missingEn: string;
  missingTh: string;
  examples: CriterionPerfectExample[];
}

export interface WritingCriterionReport {
  id: string;
  weight: number;
  scorePercent: number;
  pointsOn160: number;
  summary: BilingualLine;
  breakdown: CriterionBreakdownPoint[];
  toPerfect?: CriterionToPerfect;
}

export interface ImprovementPoint extends BilingualLine {
  id: string;
  category: WritingHighlightType | "general";
}

/** Hover highlights on punctuated writing (same UX as read-and-speak transcript). */
export interface WritingSubmissionHighlight {
  id: string;
  start: number;
  end: number;
  isPositive: boolean;
  noteEn: string;
  noteTh: string;
}

export interface EssayHighlight {
  start: number;
  end: number;
  type: WritingHighlightType;
  isPositive: boolean;
  noteEn: string;
  noteTh: string;
  /** Hover card — main label */
  headlineEn?: string;
  headlineTh?: string;
  /** e.g. "Although + S + V, S + V." for strong grammar */
  patternEn?: string;
  patternTh?: string;
  /** e.g. "+ Grammar: good complex structure" or "− Grammar: SVA issue" */
  scoreLineEn?: string;
  scoreLineTh?: string;
  /** Shown when isPositive is false */
  fixEn?: string;
  fixTh?: string;
}

export interface StudySentenceSuggestion extends BilingualLine {
  id: string;
}

export interface StudyVocabularySuggestion {
  id: string;
  termEn: string;
  termTh: string;
  noteEn: string;
  noteTh: string;
}

/** Same shape as photo “vocabulary upgrade” rows (B2/C1 alternatives). */
export interface WritingVocabularyUpgrade {
  id: string;
  originalWord: string;
  upgradedWord: string;
  meaningTh: string;
  exampleEn: string;
  exampleTh: string;
}

/** Notebook folder a score-rung change belongs to. */
export type ScoreRungChangeCategory = "grammar" | "vocabulary" | "coherence";

/**
 * One targeted edit inside a score-rung rewrite. Rendered as a green
 * highlight + underline on the rung text, with a one-line Thai explanation
 * and a save-to-notebook action filed under `category`.
 */
export interface ScoreRungChange {
  id: string;
  /** Span into the rung sample's `text` (resolved server-side). */
  start: number;
  end: number;
  category: ScoreRungChangeCategory;
  /** The learner's own wording this replaced (may be empty when a word was added). */
  original: string;
  /** Short, plain Thai — what changed and why it scores. */
  noteTh: string;
  noteEn: string;
}

/**
 * The learner's own answer rewritten at one rung of the score ladder —
 * same ideas, same length, only grammar / vocabulary / linking fixed.
 */
export interface ScoreRungSample {
  id: string;
  /** Target on the 0–160 ladder (90 / 110 / 130 / 150). */
  target160: number;
  /** CEFR band this rung represents, e.g. "B1–B2". */
  bandLabel: string;
  text: string;
  wordCount: number;
  /** Up to 6 green-highlight edits. */
  changes: ScoreRungChange[];
  headlineEn: string;
  headlineTh: string;
}

/** "How to get +20 from here" — the next two rungs above the learner's score. */
export interface ScoreRungLadder {
  currentScore160: number;
  /** Word count of the learner's own punctuated answer (the length budget). */
  learnerWordCount: number;
  rungs: ScoreRungSample[];
}

export interface AiRewardBonus {
  creditsGranted: number;
  expiresAt: string;
  scoreGain: number;
  previousScore160: number;
  currentScore160: number;
  messageEn: string;
  messageTh: string;
}

export interface WritingAttemptReport {
  gradingSource?: "gemini" | "local";
  attemptId: string;
  topicId: string;
  topicTitleEn: string;
  topicTitleTh: string;
  prepMinutes: number;
  /** "interactive" = DET Interactive Writing (follow-up shown only after the main response). */
  taskFormat?: "interactive";
  /** Task score includes +10 (capped at 100) when learner used personal or hypothetical personal experience. */
  taskPersonalExperienceBoostApplied?: boolean;
  /** Main task response only (first writing box) — raw as typed. */
  essay: string;
  /** Present when the topic had follow-ups; answers in the same order (raw). */
  followUpResponses?: Array<{
    promptEn: string;
    promptTh: string;
    answer: string;
    /** Punctuation-normalized answer for display/scoring (Gemini). */
    answerPunctuated?: string;
  }>;
  /**
   * Main essay after punctuation pass (read-and-speak style). When set, submission UI
   * uses this + `mainSubmissionHighlights` instead of legacy `highlights` on raw essay.
   */
  punctuatedEssay?: string;
  /** Highlights on `punctuatedEssay` (green / amber hover). */
  mainSubmissionHighlights?: WritingSubmissionHighlight[];
  /** Parallel to follow-up answers; each array is highlights on that answer’s punctuated text. */
  followUpSubmissionHighlights?: WritingSubmissionHighlight[][];
  /**
   * Legacy: full raw bundle for old highlight offsets. Prefer punctuated fields when present.
   */
  submissionForReview?: string;
  wordCount: number;
  submittedAt: string;
  score160: number;
  grammar: WritingCriterionReport;
  vocabulary: WritingCriterionReport;
  coherence: WritingCriterionReport;
  taskRelevancy: WritingCriterionReport;
  improvementPoints: ImprovementPoint[];
  highlights: EssayHighlight[];
  /** Up to 7 bilingual sentence patterns to practise (filled by scorer or local fallback). */
  studySentences?: StudySentenceSuggestion[];
  /** Up to 10 vocabulary items with short notes (filled by scorer or local fallback). */
  studyVocabulary?: StudyVocabularySuggestion[];
  /** When Gemini returns B2/C1 upgrade pairs (aligned with write-about-photo). */
  vocabularyUpgradeSuggestions?: WritingVocabularyUpgrade[];
  /** "How to get +20 from here" — their own answer rewritten at the next two rungs. */
  scoreRungs?: ScoreRungLadder;
  /** Temporary AI credit reward for redeemed improvement runs. */
  rewardBonus?: AiRewardBonus;
}

export interface NotebookCustomCategory {
  id: string;
  name: string;
  createdAt: string;
}

/**
 * Rich card when saving a punctuated-submission highlight (read-then-speak or read-then-write).
 * Renders as a score strip + criterion grid + highlighted quote + grader notes.
 */
export interface RubricHighlightNotebookCard {
  kind: "read-speak-highlight" | "read-write-highlight";
  score160: number;
  topicTitleEn: string;
  topicTitleTh: string;
  grammarPercent: number;
  vocabularyPercent: number;
  coherencePercent: number;
  taskPercent: number;
  grammarPoints160: number;
  vocabularyPoints160: number;
  coherencePoints160: number;
  taskPoints160: number;
  highlightedSnippet: string;
  highlightPositive: boolean;
  noteEn: string;
  noteTh: string;
}

/** @deprecated Use RubricHighlightNotebookCard */
export type SpeakingNotebookHighlightCard = RubricHighlightNotebookCard;

/** Saved notebook row. Always includes built-in `all` plus ≥1 of grammar | vocabulary | production-feedback; optional custom category ids. */
export interface NotebookEntry {
  id: string;
  source:
    | "writing-read-and-write"
    | "speaking-read-and-speak"
    | "speak-about-photo"
    | "write-about-photo"
    | "reading-comprehension"
    | "vocabulary-comprehension"
    | "fill-in-blank"
    | "interactive-conversation"
    | "real-word"
    | "dialogue-summary"
    | "interactive-speaking"
    | "mini-study-lesson"
    | "campus-vocab"
    | "dictation";
  categoryIds: string[];
  titleEn: string;
  titleTh: string;
  bodyEn: string;
  bodyTh: string;
  /**
   * When set, the list shows `bodyEn`/`bodyTh` as a short preview and offers “See in full”
   * (e.g. entire read-then-speak report).
   */
  fullBodyEn?: string;
  fullBodyTh?: string;
  /** Learner's own note for this card. */
  userNote: string;
  excerpt?: string;
  attemptId?: string;
  createdAt: string;
  /** Last change (review, mastered, note). The local/server merge keeps the newer of this or `createdAt`. */
  updatedAt?: string;
  /** Read-then-speak / read-then-write: structured layout for a saved submission highlight. */
  rubricHighlightCard?: RubricHighlightNotebookCard;
  /** Vocabulary word the learner marked "I remember this by heart" — hidden from the active review deck, still browsable/restorable. */
  mastered?: boolean;
  /** Words-to-know (missed in Listen & Type or the Real Word level test): level, DET score, review state. */
  wordInfo?: NotebookWordInfo;
}

export interface NotebookWordInfo {
  cefr: "A2" | "B1" | "B2" | "C1" | "C2";
  /** DET score the word belongs to (A2 80 · B1 100 · B2 125 · C1 130 · C2 140). */
  score: number;
  /** Times the learner missed it (Listen & Type or Real Word). */
  missCount: number;
  /** Listen & Type: what they typed instead the last time ("" when they skipped it or it came from Real Word). */
  heardAs: string;
  /** Local day (yyyy-mm-dd) of the last first-try correct review. A second correct day masters the word. */
  lastOkDay?: string;
  /** A learner-style misspelling ("acheive") for the daily "spelled right?" question; from Real Word, the one they took for real. */
  misspelling?: string;
}
