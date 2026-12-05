import { NextResponse } from "next/server";

import { isVocabCefr } from "@/lib/dictation-vocab";
import {
  isRealWordTestAnswerRight,
  isRealWordTestLevel,
  REALWORD_LEVEL_SCORE,
  REALWORD_TEST_LEVELS,
  realWordTestCeiling,
  type RealWordTestAnswer,
} from "@/lib/realword-level-test";
import { buildRealWordLevelTest, realWordBankLookup } from "@/lib/realword-level-test-server";
import { getRequestAuthUser } from "@/lib/supabase-request-client";
import { saveWordsToKnow, type WordToKnow } from "@/lib/vocab-notebook-server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

/** A fresh random Real Word level test (5 words per level, A1 → C2). Anyone can take it. */
export async function GET() {
  return NextResponse.json({ test: buildRealWordLevelTest() }, { headers: NO_STORE });
}

function parseAnswers(raw: unknown): RealWordTestAnswer[] {
  if (!Array.isArray(raw)) return [];
  const out: RealWordTestAnswer[] = [];
  for (const a of raw.slice(0, 60)) {
    const o = (a ?? {}) as Record<string, unknown>;
    if (!isRealWordTestLevel(o.level) || typeof o.word !== "string" || typeof o.saidReal !== "boolean") continue;
    if (o.kind !== "real" && o.kind !== "misspelled" && o.kind !== "nonword") continue;
    out.push({
      level: o.level,
      word: o.word.toLowerCase().slice(0, 40),
      kind: o.kind,
      saidReal: o.saidReal,
      followUp: o.followUp === "misspelled" || o.followUp === "nonword" ? o.followUp : undefined,
    });
  }
  return out;
}

/**
 * The learner finished the test. Body: { target: number, answers: RealWordTestAnswer[] }.
 * Words they got wrong are checked against the bank and saved to the notebook's
 * "คำศัพท์ที่ต้องรู้" (A2 and up): a real word they called fake, or the right spelling of a
 * misspelling they called real (with that misspelling, for the daily "spelled right?" review).
 * A word that doesn't exist teaches nothing, so it isn't saved.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { target?: unknown; answers?: unknown } | null;
  const answers = parseAnswers(body?.answers);
  if (answers.length === 0) return NextResponse.json({ error: "answers are required" }, { status: 400, headers: NO_STORE });
  const target = Math.max(0, Math.min(160, Math.round(Number(body?.target) || 0)));

  const { supabase, user } = await getRequestAuthUser(req);
  const bank = realWordBankLookup();

  const words: WordToKnow[] = [];
  for (const a of answers) {
    if (isRealWordTestAnswerRight(a)) continue;
    const hit = a.kind === "real" ? bank.real.get(a.word) : a.kind === "misspelled" ? bank.misspelled.get(a.word) : undefined;
    if (!hit || !isVocabCefr(hit.level) || words.some((w) => w.word === hit.correct)) continue;
    words.push({ word: hit.correct, th: hit.th, cefr: hit.level, source: "real-word", misspelling: hit.misspelling });
  }
  const { entries, saved } = await saveWordsToKnow(supabase, user?.id ?? null, words);

  const ceiling = realWordTestCeiling(answers);
  if (user) {
    const cleared = ceiling ? REALWORD_TEST_LEVELS.indexOf(ceiling) + 1 : 0;
    const { error } = await supabase.from("practice_attempts").insert({
      user_id: user.id,
      source: req.headers.get("authorization") ? "app" : "web",
      task_type: "realword_level_test",
      score_pct: Math.round((cleared / REALWORD_TEST_LEVELS.length) * 100),
      detail: {
        target: target || null,
        ceiling,
        estimate: ceiling ? REALWORD_LEVEL_SCORE[ceiling] : null,
        answered: answers.length,
        missed: answers.filter((a) => !isRealWordTestAnswerRight(a)).map((a) => ({ word: a.word, kind: a.kind, level: a.level })),
        saved: words.map((w) => w.word),
      },
    });
    if (error) console.error("[realword/level-test] attempt", error.message);
  }

  return NextResponse.json({ ceiling, entries, saved }, { headers: NO_STORE });
}
