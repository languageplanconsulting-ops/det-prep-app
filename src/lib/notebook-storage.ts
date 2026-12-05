import {
  backfillNotebookEntriesToServer,
  fetchNotebookEntriesFromServer,
  deleteNotebookEntryOnServer,
  syncNotebookEntryToServer,
} from "@/lib/notebook-server-sync";
import type {
  NotebookCustomCategory,
  NotebookEntry,
  NotebookWordInfo,
  RubricHighlightNotebookCard,
} from "@/types/writing";

export { backfillNotebookEntriesToServer };

const ENTRIES_KEY = "ep-notebook-entries";
const CATEGORIES_KEY = "ep-notebook-categories";
let notebookMemoryCache: NotebookEntry[] | null = null;

/** Built-in category ids (stable). Every entry should include `all` plus ≥1 premade content bucket. */
export const NOTEBOOK_BUILTIN = {
  all: "all",
  grammar: "grammar",
  vocabulary: "vocabulary",
  productionFeedback: "production-feedback",
  /** Words missed in Listen & Type, saved automatically ("คำศัพท์ที่ต้องรู้"). Always also in `vocabulary`. */
  targetVocab: "target-vocab",
} as const;

export const NOTEBOOK_BUILTIN_LABELS: Record<string, string> = {
  [NOTEBOOK_BUILTIN.all]: "All",
  [NOTEBOOK_BUILTIN.grammar]: "Grammar",
  [NOTEBOOK_BUILTIN.vocabulary]: "Vocabulary",
  [NOTEBOOK_BUILTIN.productionFeedback]: "Production feedback",
  [NOTEBOOK_BUILTIN.targetVocab]: "Words to know",
};

const PREMADE_CONTENT = [
  NOTEBOOK_BUILTIN.grammar,
  NOTEBOOK_BUILTIN.vocabulary,
  NOTEBOOK_BUILTIN.productionFeedback,
] as const;

type LegacyNotebookRow = {
  id: string;
  source?: string;
  category: string;
  titleEn: string;
  titleTh: string;
  bodyEn: string;
  bodyTh: string;
  fullBodyEn?: string;
  fullBodyTh?: string;
  excerpt?: string;
  attemptId?: string;
  createdAt: string;
};

function isLegacyRow(o: Record<string, unknown>): o is LegacyNotebookRow {
  return typeof o.category === "string" && !Array.isArray(o.categoryIds);
}

function parseRubricHighlightCard(raw: unknown): RubricHighlightNotebookCard | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const kindRaw = o.kind;
  const kind: RubricHighlightNotebookCard["kind"] =
    kindRaw === "read-write-highlight"
      ? "read-write-highlight"
      : "read-speak-highlight";
  if (typeof o.score160 !== "number") return undefined;
  if (typeof o.highlightedSnippet !== "string") return undefined;
  if (typeof o.highlightPositive !== "boolean") return undefined;
  return {
    kind,
    score160: o.score160,
    topicTitleEn: String(o.topicTitleEn ?? ""),
    topicTitleTh: String(o.topicTitleTh ?? ""),
    grammarPercent: Number(o.grammarPercent ?? 0),
    vocabularyPercent: Number(o.vocabularyPercent ?? 0),
    coherencePercent: Number(o.coherencePercent ?? 0),
    taskPercent: Number(o.taskPercent ?? 0),
    grammarPoints160: Number(o.grammarPoints160 ?? 0),
    vocabularyPoints160: Number(o.vocabularyPoints160 ?? 0),
    coherencePoints160: Number(o.coherencePoints160 ?? 0),
    taskPoints160: Number(o.taskPoints160 ?? 0),
    highlightedSnippet: o.highlightedSnippet,
    highlightPositive: o.highlightPositive,
    noteEn: String(o.noteEn ?? ""),
    noteTh: String(o.noteTh ?? ""),
  };
}

function migrateEntry(raw: unknown): NotebookEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!o.id || !o.createdAt) return null;

  let categoryIds: string[];
  let userNote: string;

  if (isLegacyRow(o)) {
    const map: Record<string, string[]> = {
      grammar: [NOTEBOOK_BUILTIN.all, NOTEBOOK_BUILTIN.grammar],
      vocabulary: [NOTEBOOK_BUILTIN.all, NOTEBOOK_BUILTIN.vocabulary],
      coherence: [NOTEBOOK_BUILTIN.all, NOTEBOOK_BUILTIN.productionFeedback],
      task: [NOTEBOOK_BUILTIN.all, NOTEBOOK_BUILTIN.productionFeedback],
      improvement: [NOTEBOOK_BUILTIN.all, NOTEBOOK_BUILTIN.productionFeedback],
      general: [NOTEBOOK_BUILTIN.all, NOTEBOOK_BUILTIN.productionFeedback],
    };
    categoryIds = map[o.category] ?? [
      NOTEBOOK_BUILTIN.all,
      NOTEBOOK_BUILTIN.productionFeedback,
    ];
    userNote = "";
  } else {
    categoryIds = Array.isArray(o.categoryIds)
      ? (o.categoryIds as string[]).filter((s) => typeof s === "string")
      : [NOTEBOOK_BUILTIN.all, NOTEBOOK_BUILTIN.productionFeedback];
    userNote = typeof o.userNote === "string" ? o.userNote : "";
  }

  const rawSource = o.source;
  const source: NotebookEntry["source"] =
    rawSource === "speaking-read-and-speak"
      ? "speaking-read-and-speak"
      : rawSource === "speak-about-photo"
        ? "speak-about-photo"
        : rawSource === "write-about-photo"
          ? "write-about-photo"
          : rawSource === "reading-comprehension"
          ? "reading-comprehension"
          : rawSource === "vocabulary-comprehension"
            ? "vocabulary-comprehension"
            : rawSource === "fill-in-blank"
              ? "fill-in-blank"
              : rawSource === "interactive-conversation"
                ? "interactive-conversation"
                : rawSource === "real-word"
                  ? "real-word"
                  : rawSource === "dialogue-summary"
                    ? "dialogue-summary"
                    : rawSource === "campus-vocab"
                      ? "campus-vocab"
                      : rawSource === "dictation"
                        ? "dictation"
                        : "writing-read-and-write";

  return {
    id: String(o.id),
    source,
    categoryIds: normalizeCategoryIds(categoryIds),
    titleEn: String(o.titleEn ?? ""),
    titleTh: String(o.titleTh ?? ""),
    bodyEn: String(o.bodyEn ?? ""),
    bodyTh: String(o.bodyTh ?? ""),
    fullBodyEn: typeof o.fullBodyEn === "string" ? o.fullBodyEn : undefined,
    fullBodyTh: typeof o.fullBodyTh === "string" ? o.fullBodyTh : undefined,
    userNote,
    excerpt: o.excerpt != null ? String(o.excerpt) : undefined,
    attemptId: o.attemptId != null ? String(o.attemptId) : undefined,
    createdAt: String(o.createdAt),
    updatedAt: typeof (o as Record<string, unknown>).updatedAt === "string" ? String((o as Record<string, unknown>).updatedAt) : undefined,
    rubricHighlightCard:
      parseRubricHighlightCard((o as Record<string, unknown>).rubricHighlightCard) ??
      parseRubricHighlightCard((o as Record<string, unknown>).speakingHighlightCard),
    mastered: (o as Record<string, unknown>).mastered === true,
    wordInfo: parseWordInfo((o as Record<string, unknown>).wordInfo),
  };
}

function parseWordInfo(raw: unknown): NotebookWordInfo | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const cefr = o.cefr;
  if (cefr !== "A2" && cefr !== "B1" && cefr !== "B2" && cefr !== "C1" && cefr !== "C2") return undefined;
  return {
    cefr,
    score: Number(o.score ?? 0),
    missCount: Math.max(1, Number(o.missCount ?? 1)),
    heardAs: typeof o.heardAs === "string" ? o.heardAs : "",
    lastOkDay: typeof o.lastOkDay === "string" ? o.lastOkDay : undefined,
    misspelling: typeof o.misspelling === "string" && o.misspelling ? o.misspelling : undefined,
  };
}

export function normalizeCategoryIds(ids: string[]): string[] {
  const set = new Set(ids.map((s) => s.trim()).filter(Boolean));
  set.add(NOTEBOOK_BUILTIN.all);
  const hasPremade = PREMADE_CONTENT.some((p) => set.has(p));
  if (!hasPremade) set.add(NOTEBOOK_BUILTIN.productionFeedback);
  return [...set];
}

function premadeCount(ids: string[]): number {
  return PREMADE_CONTENT.filter((p) => ids.includes(p)).length;
}

export function canRemovePremadeCategory(
  ids: string[],
  removeId: string,
): boolean {
  if (!PREMADE_CONTENT.includes(removeId as (typeof PREMADE_CONTENT)[number]))
    return true;
  const next = ids.filter((x) => x !== removeId);
  return premadeCount(next) >= 1;
}

export function loadNotebook(): NotebookEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ENTRIES_KEY);
    if (!raw) return notebookMemoryCache ?? [];
    const parsed = JSON.parse(raw) as unknown[];
    if (!Array.isArray(parsed)) return notebookMemoryCache ?? [];
    const migrated = parsed
      .map(migrateEntry)
      .filter((e): e is NotebookEntry => e !== null);
    notebookMemoryCache = migrated;
    return migrated;
  } catch {
    return notebookMemoryCache ?? [];
  }
}

export function saveNotebook(entries: NotebookEntry[]): void {
  notebookMemoryCache = entries;
  localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
}

function mergeNotebookEntries(
  localEntries: NotebookEntry[],
  remoteEntries: NotebookEntry[],
): NotebookEntry[] {
  const byId = new Map<string, NotebookEntry>();
  for (const entry of remoteEntries) byId.set(entry.id, entry);
  for (const entry of localEntries) {
    const prev = byId.get(entry.id);
    if (!prev) {
      byId.set(entry.id, entry);
      continue;
    }
    // A change made elsewhere (the app's daily review, another browser) carries a newer
    // updatedAt even though createdAt is unchanged.
    const prevAt = Date.parse(prev.updatedAt ?? prev.createdAt);
    const nextAt = Date.parse(entry.updatedAt ?? entry.createdAt);
    if (!Number.isNaN(nextAt) && (Number.isNaN(prevAt) || nextAt >= prevAt)) {
      byId.set(entry.id, entry);
    }
  }
  return [...byId.values()].sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function loadCustomCategories(): NotebookCustomCategory[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NotebookCustomCategory[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomCategories(cats: NotebookCustomCategory[]): void {
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(cats));
}

export function addCustomCategory(name: string): NotebookCustomCategory {
  const trimmed = name.trim();
  const cat: NotebookCustomCategory = {
    id: `custom-${crypto.randomUUID()}`,
    name: trimmed || "Untitled",
    createdAt: new Date().toISOString(),
  };
  const list = loadCustomCategories();
  list.push(cat);
  saveCustomCategories(list);
  return cat;
}

export function renameCustomCategory(id: string, name: string): void {
  const list = loadCustomCategories().map((c) =>
    c.id === id ? { ...c, name: name.trim() || c.name } : c,
  );
  saveCustomCategories(list);
}

export function deleteCustomCategory(id: string): void {
  saveCustomCategories(loadCustomCategories().filter((c) => c.id !== id));
  const entries = loadNotebook().map((e) => ({
    ...e,
    categoryIds: normalizeCategoryIds(e.categoryIds.filter((c) => c !== id)),
  }));
  saveNotebook(entries);
}

export async function addNotebookEntry(
  entry: Omit<NotebookEntry, "id" | "createdAt">,
): Promise<NotebookEntry> {
  const src: NotebookEntry["source"] =
    entry.source === "speaking-read-and-speak"
      ? "speaking-read-and-speak"
      : entry.source === "speak-about-photo"
        ? "speak-about-photo"
        : entry.source === "write-about-photo"
          ? "write-about-photo"
          : entry.source === "reading-comprehension"
          ? "reading-comprehension"
          : entry.source === "vocabulary-comprehension"
            ? "vocabulary-comprehension"
            : entry.source === "fill-in-blank"
              ? "fill-in-blank"
              : entry.source === "interactive-conversation"
                ? "interactive-conversation"
                : entry.source === "real-word"
                  ? "real-word"
                  : entry.source === "dialogue-summary"
                    ? "dialogue-summary"
                    : entry.source === "mini-study-lesson"
                      ? "mini-study-lesson"
                      : entry.source === "campus-vocab"
                        ? "campus-vocab"
                        : "writing-read-and-write";
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `nb-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const full: NotebookEntry = {
    ...entry,
    source: src,
    categoryIds: normalizeCategoryIds(entry.categoryIds),
    userNote: entry.userNote?.trim() ?? "",
    id,
    createdAt: new Date().toISOString(),
  };
  const list = [full, ...loadNotebook().filter((e) => e.id !== full.id)];
  let serverOk = false;
  let localOk = false;

  try {
    await syncNotebookEntryToServer(full);
    serverOk = true;
  } catch {
    serverOk = false;
  }

  try {
    saveNotebook(list);
    localOk = true;
  } catch {
    notebookMemoryCache = list;
    localOk = false;
  }

  if (!serverOk && !localOk) {
    throw new Error(
      "Notebook save failed — server sync and browser storage both failed.",
    );
  }

  // Let a running timed-practice session count "new words learned today".
  // Event name mirrors NOTEBOOK_ADDED_EVENT in @/lib/practice-timed-random.
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("ep-notebook-added", { detail: { word: full.titleEn } }));
    } catch {
      /* ignore */
    }
  }

  return full;
}

export function updateNotebookEntry(
  id: string,
  patch: Partial<
    Pick<NotebookEntry, "categoryIds" | "userNote" | "fullBodyEn" | "fullBodyTh" | "mastered" | "wordInfo">
  >,
): void {
  const list = loadNotebook();
  const i = list.findIndex((e) => e.id === id);
  if (i === -1) return;
  const next = { ...list[i], ...patch, updatedAt: new Date().toISOString() };
  if (patch.categoryIds) {
    next.categoryIds = normalizeCategoryIds(patch.categoryIds);
  }
  list[i] = next;
  saveNotebook(list);
  syncNotebookEntryToServer(next);
}

export function deleteNotebookEntry(id: string): void {
  saveNotebook(loadNotebook().filter((e) => e.id !== id));
  deleteNotebookEntryOnServer(id);
}

function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * A first-try correct review of a word. Ordinary vocabulary is mastered at once (as before);
 * a word saved from Listen & Type needs a correct answer on two different days, so one
 * lucky guess doesn't retire it. Returns the updated entry, or null if it isn't in the notebook.
 */
export function recordVocabReviewCorrect(id: string): NotebookEntry | null {
  const entry = loadNotebook().find((e) => e.id === id);
  if (!entry) return null;
  if (!entry.wordInfo) {
    updateNotebookEntry(id, { mastered: true });
    return { ...entry, mastered: true };
  }
  const today = localDay();
  if (entry.wordInfo.lastOkDay && entry.wordInfo.lastOkDay !== today) {
    updateNotebookEntry(id, { mastered: true });
    return { ...entry, mastered: true };
  }
  const wordInfo = { ...entry.wordInfo, lastOkDay: today };
  updateNotebookEntry(id, { wordInfo });
  return { ...entry, wordInfo };
}

/** One-time rewrite after migration (optional compact). */
export function persistMigratedNotebook(): void {
  saveNotebook(loadNotebook());
}

/**
 * Merge entries the server already saved (or that only belong in this browser, for a
 * signed-out learner) into the local notebook — no server call. Newer `createdAt` wins.
 */
export function mergeNotebookEntriesLocal(entries: NotebookEntry[]): void {
  if (typeof window === "undefined" || entries.length === 0) return;
  const incoming = entries.map(migrateEntry).filter((e): e is NotebookEntry => e !== null);
  const merged = mergeNotebookEntries(loadNotebook(), incoming);
  try {
    saveNotebook(merged);
  } catch {
    notebookMemoryCache = merged;
  }
}

export async function hydrateNotebookFromServer(): Promise<NotebookEntry[]> {
  const local = loadNotebook();
  const remote = await fetchNotebookEntriesFromServer();
  const merged = mergeNotebookEntries(local, remote);
  try {
    saveNotebook(merged);
  } catch {
    notebookMemoryCache = merged;
  }
  return merged;
}
