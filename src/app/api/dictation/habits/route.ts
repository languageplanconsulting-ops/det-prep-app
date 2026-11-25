import { NextResponse } from "next/server";

import {
  findDictationHabits,
  type DictationAnswerSample,
} from "@/lib/dictation-mistakes";
import { createServiceRoleSupabase } from "@/lib/supabase-admin";
import { getRequestAuthUser } from "@/lib/supabase-request-client";

/** How many of the learner's most recent dictation answers the habits are drawn from. */
const HABIT_WINDOW = 20;

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

type DictationResponse = {
  step_index?: number;
  task_type?: string;
  answer?: unknown;
  adaptive?: { sentence?: string } | null;
};

function typedOf(answer: unknown): string {
  if (typeof answer === "string") return answer;
  if (answer && typeof answer === "object") {
    const o = answer as Record<string, unknown>;
    if (o.skippedByAdmin === true) return "";
    if (typeof o.answer === "string") return o.answer;
    if (typeof o.text === "string") return o.text;
  }
  return "";
}

/**
 * The signed-in learner's recurring dictation mistakes (missing -ed, commas,
 * spelling, …) across their latest practice, mock and mini-diagnosis answers.
 * Works with the web cookie session and the mobile Bearer token.
 */
export async function GET(req: Request) {
  const { user } = await getRequestAuthUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });

  const db = createServiceRoleSupabase();
  const samples: DictationAnswerSample[] = [];

  // Practice (web + app). Only attempts saved since the typed text started being stored.
  const { data: practice } = await db
    .from("practice_attempts")
    .select("detail,created_at")
    .eq("user_id", user.id)
    .eq("task_type", "dictation")
    .not("detail->>typed", "is", null)
    .order("created_at", { ascending: false })
    .limit(HABIT_WINDOW);
  for (const row of practice ?? []) {
    const d = (row.detail ?? {}) as Record<string, unknown>;
    samples.push({ expected: String(d.expected ?? ""), typed: String(d.typed ?? ""), at: row.created_at });
  }

  // Mock tests and the mini diagnosis keep every typed answer in the session row.
  const sources = [
    { sessions: "mock_fixed_sessions", items: "mock_fixed_set_items" },
    { sessions: "mini_diagnosis_sessions", items: "mini_diagnosis_set_items" },
  ] as const;
  for (const src of sources) {
    const { data: sessions } = await db
      .from(src.sessions)
      .select("set_id,responses,started_at")
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(8);
    const withDictation = (sessions ?? []).filter((s) =>
      (Array.isArray(s.responses) ? (s.responses as DictationResponse[]) : []).some((r) => r.task_type === "dictation"),
    );
    if (withDictation.length === 0) continue;
    // Only the reference text — never the whole item (mock items carry inline audio).
    const { data: items } = await db
      .from(src.items)
      .select("set_id,step_index,correct_answer,ref:content->>reference_sentence")
      .in("set_id", [...new Set(withDictation.map((s) => s.set_id as string))])
      .eq("task_type", "dictation");
    const refOf = new Map(
      (items ?? []).map((i: { set_id: string; step_index: number; correct_answer: unknown; ref: string | null }) => [
        `${i.set_id}:${i.step_index}`,
        String((i.correct_answer as { answer?: unknown } | null)?.answer ?? i.ref ?? ""),
      ]),
    );
    for (const s of withDictation) {
      for (const r of (s.responses ?? []) as DictationResponse[]) {
        if (r.task_type !== "dictation") continue;
        // Adaptive mock dictation: the sentence actually played, not the step's fixed one.
        const expected = r.adaptive?.sentence ?? refOf.get(`${s.set_id}:${r.step_index}`) ?? "";
        samples.push({ expected, typed: typedOf(r.answer), at: s.started_at as string | null });
      }
    }
  }

  const recent = samples
    .filter((s) => s.expected.trim() && s.typed.trim())
    .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")))
    .slice(0, HABIT_WINDOW);

  const { answersAnalysed, habits } = findDictationHabits(recent, { top: 3, minAnswers: 2 });
  return NextResponse.json({ window: HABIT_WINDOW, answersAnalysed, habits }, { headers: NO_STORE });
}
