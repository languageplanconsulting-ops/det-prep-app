import { NextResponse } from "next/server";

import { buildMiniDiagnosisResultFields, scoreMiniDiagnosisAnswer } from "@/lib/mini-diagnosis/grade-step";
import { createServiceRoleSupabase } from "@/lib/supabase-admin";
import { createRequestSupabase } from "@/lib/supabase-request-client";

/**
 * Lets a learner redo ONLY the write-about-photo step of a finished mini
 * diagnosis, and only when an admin has voided that step (the photo failed to
 * load on our side). The redo is graded exactly like the live test, then the
 * whole result is recomputed so the report shows the new score straight away.
 */
type ResponseRow = {
  step_index: number;
  task_type: string;
  score: number;
  answer?: unknown;
  review?: Record<string, unknown> | null;
  voided?: boolean;
  [key: string]: unknown;
};

export async function POST(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const body = (await req.json().catch(() => ({}))) as { text?: unknown };
  const text = String(body.text ?? "").trim();
  if (!text) return NextResponse.json({ error: "กรุณาเขียนคำตอบก่อนส่ง" }, { status: 400 });

  const userClient = await createRequestSupabase(req);
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createServiceRoleSupabase();
  const { data: result, error } = await admin
    .from("mini_diagnosis_results")
    .select("id,session_id,set_id,report_payload")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!result) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const payload = (result.report_payload ?? {}) as { responses?: ResponseRow[] } & Record<string, unknown>;
  const responses = Array.isArray(payload.responses) ? payload.responses : [];
  const photo = responses.find((r) => r.task_type === "write_about_photo");
  if (!photo?.voided) {
    return NextResponse.json({ error: "ข้อนี้ไม่ได้เปิดให้ทำใหม่", code: "not_open" }, { status: 409 });
  }

  const { data: step, error: stepErr } = await admin
    .from("mini_diagnosis_set_items")
    .select("step_index,task_type,content,correct_answer")
    .eq("set_id", result.set_id)
    .eq("step_index", photo.step_index)
    .maybeSingle();
  if (stepErr || !step) return NextResponse.json({ error: "Step not found" }, { status: 404 });

  let scored: Awaited<ReturnType<typeof scoreMiniDiagnosisAnswer>>;
  try {
    scored = await scoreMiniDiagnosisAnswer({
      req,
      taskType: "write_about_photo",
      answer: { text },
      correct: step.correct_answer,
      step,
    });
  } catch (err) {
    console.error("[mini-diagnosis/redo-photo] grading failed; nothing saved", err);
    return NextResponse.json(
      { error: "ระบบตรวจคะแนนขัดข้องชั่วคราว คำตอบยังไม่ถูกบันทึก กรุณากดส่งอีกครั้งในอีกสักครู่" },
      { status: 503 },
    );
  }

  const redone: ResponseRow = {
    step_index: photo.step_index,
    task_type: "write_about_photo",
    answer: { text },
    score: scored.score,
    review: scored.review ?? null,
    redone_at: new Date().toISOString(),
    // Keep what was there before, for the audit trail.
    replaced: { answer: photo.answer, score: photo.score, review: photo.voided_original_review ?? photo.review },
  };
  const nextResponses = responses.map((r) => (r === photo ? redone : r));
  const { scoreBreakdown, ...fields } = buildMiniDiagnosisResultFields(nextResponses);

  const { data: saved, error: saveErr } = await admin
    .from("mini_diagnosis_results")
    .update({ ...fields, report_payload: { ...payload, responses: nextResponses, scoreBreakdown } })
    .eq("id", result.id)
    .select("id")
    .maybeSingle();
  if (saveErr || !saved) {
    return NextResponse.json({ error: saveErr?.message ?? "Save failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, total: fields.actual_total, writing: fields.actual_writing });
}
