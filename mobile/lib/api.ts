import { API_BASE_URL } from "./config";
import type { DictationHabit } from "./dictation-mistakes";
import type { RealWordTest, RealWordTestAnswer } from "./realword-level-test";
import { getAdminToken, setAdminToken, clearAdminToken } from "./admin-unlock";
import { getSupabase } from "./supabase";
import type {
  DictationDifficulty,
  DictationItem,
  DialogueSummaryAttemptReport,
  InteractiveSpeakingAttemptReport,
  InteractiveSpeakingScenario,
  InteractiveSpeakingTurnRecord,
  PracticeSkillId,
  QuotaSummary,
} from "./types";

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error(
      `Cannot reach API at ${API_BASE_URL}. ` +
        "If you are previewing in the browser, run the website locally (npm run dev) " +
        "and set EXPO_PUBLIC_API_BASE_URL=http://localhost:3000 in mobile/.env — " +
        "or deploy the latest website to production.",
    );
  }
}

export async function authHeaders(): Promise<HeadersInit> {
  const { data } = await getSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Not signed in");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  const adminToken = await getAdminToken();
  if (adminToken) {
    headers["x-ep-admin-token"] = adminToken;
  }
  return headers;
}

/** Unlock VIP-equivalent API access (unlimited AI grading, etc.). */
export async function unlockWithAdminCode(code: string): Promise<string | null> {
  const res = await apiFetch(`${API_BASE_URL}/api/admin/simple-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: code.trim() }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; token?: string };
  if (!res.ok) {
    return data.error ?? "Invalid admin code";
  }
  if (data.token) {
    await setAdminToken(data.token);
  }
  return null;
}

export async function clearAdminUnlock(): Promise<void> {
  await clearAdminToken();
}

export async function fetchQuotaSummary(): Promise<QuotaSummary> {
  const res = await apiFetch(`${API_BASE_URL}/api/account/quota-summary`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Quota failed (${res.status})`);
  return res.json() as Promise<QuotaSummary>;
}

export async function fetchPracticeSet<T>(params: {
  skill: PracticeSkillId;
  round: number;
  difficulty?: string;
  set: number;
  exam?: number;
  passage?: number;
}): Promise<T> {
  const q = new URLSearchParams({
    skill: params.skill,
    round: String(params.round),
    set: String(params.set),
  });
  if (params.difficulty) q.set("difficulty", params.difficulty);
  if (params.exam) q.set("exam", String(params.exam));
  if (params.passage) q.set("passage", String(params.passage));

  const res = await apiFetch(`${API_BASE_URL}/api/practice/content/set?${q}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `Set not found (${res.status})`);
  }
  const body = (await res.json()) as { data: T };
  return body.data;
}

export async function fetchPracticeSetList(params: {
  skill: PracticeSkillId;
  round: number;
  difficulty?: string;
}): Promise<number[]> {
  const q = new URLSearchParams({
    skill: params.skill,
    round: String(params.round),
    list: "1",
  });
  if (params.difficulty) q.set("difficulty", params.difficulty);

  const res = await apiFetch(`${API_BASE_URL}/api/practice/content/set?${q}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? "Practice API not found on server (404). Deploy the latest website, or use a local API (npm run dev + EXPO_PUBLIC_API_BASE_URL=http://localhost:3000)."
        : `List failed (${res.status})`,
    );
  }
  const body = (await res.json()) as { setNumbers: number[] };
  return body.setNumbers ?? [];
}

export async function fetchPracticeSetMeta<T>(params: {
  skill: PracticeSkillId;
  round: number;
  difficulty?: string;
  set: number;
}): Promise<T> {
  const q = new URLSearchParams({
    skill: params.skill,
    round: String(params.round),
    set: String(params.set),
    meta: "1",
  });
  if (params.difficulty) q.set("difficulty", params.difficulty);

  const res = await apiFetch(`${API_BASE_URL}/api/practice/content/set?${q}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `Meta failed (${res.status})`);
  }
  const body = (await res.json()) as { data: T };
  return body.data;
}

export async function fetchDictationItem(
  round: number,
  difficulty: DictationDifficulty,
  set: number,
): Promise<DictationItem> {
  return fetchPracticeSet<DictationItem>({
    skill: "dictation",
    round,
    difficulty,
    set,
  });
}

export async function startStudySession(args: {
  exerciseType: string;
  skill: string;
  difficulty?: string;
  setId?: string;
}): Promise<string> {
  const res = await apiFetch(`${API_BASE_URL}/api/study/session`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Could not start session (${res.status})`);
  const body = (await res.json()) as { sessionId: string };
  return body.sessionId;
}

export async function finishStudySession(args: {
  sessionId?: string;
  exerciseType: string;
  setId?: string;
  score: number;
  completed: boolean;
  duration_seconds?: number;
  submission_payload?: unknown;
  report_payload?: unknown;
}): Promise<void> {
  const res = await apiFetch(`${API_BASE_URL}/api/study/session`, {
    method: "PUT",
    headers: await authHeaders(),
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Could not save session (${res.status})`);
}

export async function submitDialogueSummaryReport(args: {
  attemptId: string;
  summary: string;
  exam: unknown;
  submittedAt?: string;
}): Promise<DialogueSummaryAttemptReport> {
  const res = await apiFetch(`${API_BASE_URL}/api/dialogue-summary-report`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({
      attemptId: args.attemptId,
      summary: args.summary,
      exam: args.exam,
      submittedAt: args.submittedAt ?? new Date().toISOString(),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as DialogueSummaryAttemptReport | {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(
      typeof data === "object" && data && "error" in data && data.error
        ? data.error
        : `Grading failed (${res.status})`,
    );
  }
  return data as DialogueSummaryAttemptReport;
}

export async function fetchInteractiveSpeakingScenarios(
  round?: number,
): Promise<InteractiveSpeakingScenario[]> {
  const q = round ? `?round=${round}` : "";
  const res = await apiFetch(`${API_BASE_URL}/api/practice/content/interactive-speaking${q}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Scenarios failed (${res.status})`);
  const body = (await res.json()) as { scenarios: InteractiveSpeakingScenario[] };
  return body.scenarios ?? [];
}

export async function fetchInteractiveSpeakingScenario(
  id: string,
): Promise<InteractiveSpeakingScenario> {
  const res = await apiFetch(
    `${API_BASE_URL}/api/practice/content/interactive-speaking?id=${encodeURIComponent(id)}`,
    { headers: await authHeaders() },
  );
  if (!res.ok) throw new Error(`Scenario not found (${res.status})`);
  const body = (await res.json()) as { scenario: InteractiveSpeakingScenario };
  return body.scenario;
}

export async function interactiveSpeakingStart(args: {
  attemptId: string;
  scenarioId: string;
}): Promise<void> {
  const res = await apiFetch(`${API_BASE_URL}/api/interactive-speaking/start`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? `Could not start (${res.status})`);
  }
}

export async function interactiveSpeakingNext(args: {
  scenarioTitleEn: string;
  scenarioTitleTh: string;
  starterQuestionEn: string;
  starterQuestionTh: string;
  nextTurnNumber: number;
  history: { questionEn: string; answerTranscript: string }[];
}): Promise<{ questionEn: string; questionTh: string }> {
  const res = await apiFetch(`${API_BASE_URL}/api/interactive-speaking-next`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(args),
  });
  const data = (await res.json().catch(() => ({}))) as {
    questionEn?: string;
    questionTh?: string;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? `Next question failed (${res.status})`);
  return { questionEn: data.questionEn ?? "", questionTh: data.questionTh ?? "" };
}

export async function transcribeAudio(args: {
  audioBase64: string;
  mimeType: string;
}): Promise<string> {
  const res = await apiFetch(`${API_BASE_URL}/api/speech-transcribe`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(args),
  });
  const data = (await res.json().catch(() => ({}))) as { transcript?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? `Transcribe failed (${res.status})`);
  return data.transcript ?? "";
}

export async function submitInteractiveSpeakingReport(args: {
  attemptId: string;
  scenarioId: string;
  scenarioTitleEn: string;
  scenarioTitleTh: string;
  turns: InteractiveSpeakingTurnRecord[];
}): Promise<InteractiveSpeakingAttemptReport> {
  const res = await apiFetch(`${API_BASE_URL}/api/interactive-speaking-report`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({
      ...args,
      prepMinutes: 0,
      redeemed: false,
      previousScore160: null,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as InteractiveSpeakingAttemptReport | {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(
      typeof data === "object" && data && "error" in data && data.error
        ? data.error
        : `Grading failed (${res.status})`,
    );
  }
  return data as InteractiveSpeakingAttemptReport;
}

/** TTS for campus listening lessons — returns a data URI or remote URL. */
export async function synthesizeSpeech(text: string): Promise<string> {
  const res = await apiFetch(`${API_BASE_URL}/api/speech-synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, provider: "deepgram" }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    audioBase64?: string;
    mimeType?: string;
    audioUrl?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error ?? `Speech failed (${res.status})`);
  }
  if (data.audioUrl) return data.audioUrl;
  if (data.audioBase64) {
    const mime = data.mimeType ?? "audio/mpeg";
    return `data:${mime};base64,${data.audioBase64}`;
  }
  throw new Error("No audio returned");
}

export type ServerPracticeAttempt = {
  task_type: string;
  score_pct: number | null;
  detail: Record<string, unknown> | null;
  source: string;
  created_at: string;
};

/**
 * Record a finished set in practice_attempts — the same table the website reads
 * and writes, so a score earned here shows up on the web for the same account.
 * Best-effort: never throws.
 */
export async function postPracticeAttempt(input: {
  taskType: string;
  scorePct: number;
  detail?: Record<string, unknown>;
}): Promise<void> {
  try {
    await apiFetch(`${API_BASE_URL}/api/practice-attempts/sync`, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ attempt: { ...input, source: "app" } }),
    });
  } catch {
    /* best-effort */
  }
}

export type DictationHabitsResult = {
  window: number;
  answersAnalysed: number;
  habits: DictationHabit[];
};

/** The learner's top recurring dictation mistakes (practice + mock). Null on failure. */
export async function fetchDictationHabits(): Promise<DictationHabitsResult | null> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/dictation/habits`, { headers: await authHeaders() });
    if (!res.ok) return null;
    return (await res.json()) as DictationHabitsResult;
  } catch {
    return null;
  }
}

/** A word the learner missed in Listen & Type, with its Thai meaning (same shape as the website). */
export type DictationVocabWord = {
  word: string;
  th: string;
  cefr: "A2" | "B1" | "B2" | "C1" | "C2";
  /** DET score the word belongs to (A2 80 · B1 100 · B2 125 · C1 130 · C2 140). */
  score: number;
  /** What the learner typed instead, or "" when they skipped it. */
  heardAs: string;
};

/**
 * Words this answer shows the learner doesn't know yet. The server also saves them to the
 * learner's notebook ("คำศัพท์ที่ต้องรู้"), so call it once per first-try answer. Null on failure.
 */
export async function postDictationVocab(
  expected: string,
  typed: string,
): Promise<{ words: DictationVocabWord[]; saved: boolean } | null> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/dictation/vocab`, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ expected, typed }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { words?: DictationVocabWord[]; saved?: boolean };
    return { words: Array.isArray(body.words) ? body.words : [], saved: body.saved === true };
  } catch {
    return null;
  }
}

/** One saved word in the daily review deck (server order: most urgent first). */
export type DailyVocabWord = {
  id: string;
  word: string;
  th: string;
  cefr: string;
  score: number;
  missCount: number;
  /** Local day of the last first-try correct review, or null. */
  lastOkDay: string | null;
  /** A learner-style misspelling for the "spelled right?" question ("" or missing when there's none). */
  misspelling?: string;
};

export type DailyVocabDeck = { target: number | null; words: DailyVocabWord[]; distractors: string[] };

/** The learner's words-to-know still in review (same notebook as the website). Null on failure. */
export async function fetchDailyVocab(): Promise<DailyVocabDeck | null> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/dictation/vocab`, { headers: await authHeaders() });
    if (!res.ok) return null;
    return (await res.json()) as DailyVocabDeck;
  } catch {
    return null;
  }
}

/** A first-try correct answer. Correct on two different days moves the word to "จำได้แล้ว". */
export async function markDailyVocabCorrect(id: string, day: string): Promise<void> {
  try {
    await apiFetch(`${API_BASE_URL}/api/dictation/vocab`, {
      method: "PATCH",
      headers: await authHeaders(),
      body: JSON.stringify({ id, day }),
    });
  } catch {
    /* the next review just asks it again */
  }
}

/** A fresh random Real Word level test (5 words per level, A1 → C2). Null on failure. */
export async function fetchRealWordLevelTest(): Promise<RealWordTest | null> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/realword/level-test`, { headers: await authHeaders() });
    if (!res.ok) return null;
    return ((await res.json()) as { test: RealWordTest }).test;
  } catch {
    return null;
  }
}

/** Saved word from the level test (as the notebook stores it). */
export type RealWordSavedWord = { id: string; titleEn: string; titleTh: string };

/**
 * Finished level test → the server saves the words they got wrong (A2+) to "คำศัพท์ที่ต้องรู้".
 * Null on failure.
 */
export async function postRealWordLevelTest(
  target: number,
  answers: RealWordTestAnswer[],
): Promise<{ entries: RealWordSavedWord[]; saved: boolean } | null> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/realword/level-test`, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ target, answers }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { entries?: RealWordSavedWord[]; saved?: boolean };
    return { entries: Array.isArray(body.entries) ? body.entries : [], saved: body.saved === true };
  } catch {
    return null;
  }
}

/** Local yyyy-mm-dd — the "day" of a review. */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Every attempt of one task type for the signed-in user (web + app). Empty on failure. */
export async function fetchPracticeAttempts(taskType: string): Promise<ServerPracticeAttempt[]> {
  try {
    const res = await apiFetch(
      `${API_BASE_URL}/api/practice-attempts/sync?taskType=${encodeURIComponent(taskType)}`,
      { headers: await authHeaders() },
    );
    if (!res.ok) return [];
    const body = (await res.json().catch(() => ({}))) as { attempts?: ServerPracticeAttempt[] };
    return Array.isArray(body.attempts) ? body.attempts : [];
  } catch {
    return [];
  }
}

/** Permanently deletes the signed-in account (App Store 5.1.1(v)). Throws with a readable message on failure. */
export async function deleteMyAccount(): Promise<void> {
  const res = await apiFetch(`${API_BASE_URL}/api/account/delete`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ confirm: "DELETE" }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? `Delete failed (${res.status})`);
  }
}
