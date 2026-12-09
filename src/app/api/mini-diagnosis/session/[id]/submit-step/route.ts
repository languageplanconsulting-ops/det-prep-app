import { NextResponse } from "next/server";

import { getAdminAccess } from "@/lib/admin-auth";
import { buildMiniDiagnosisResultFields, scoreMiniDiagnosisAnswer } from "@/lib/mini-diagnosis/grade-step";
import { MINI_DIAGNOSIS_STEP_COUNT } from "@/lib/mini-diagnosis/sequence";
import { createRequestSupabase } from "@/lib/supabase-request-client";
import { createServiceRoleSupabase } from "@/lib/supabase-admin";

type SubmitBody = { stepIndex?: number; answer?: unknown };

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as SubmitBody;
  if (!body.stepIndex || body.stepIndex < 1 || body.stepIndex > MINI_DIAGNOSIS_STEP_COUNT) {
    return NextResponse.json({ error: "Invalid stepIndex" }, { status: 400 });
  }

  const access = await getAdminAccess();
  const isSimpleAdmin = access.ok && access.simple === true;

  const supabase = isSimpleAdmin ? createServiceRoleSupabase() : await createRequestSupabase(req);
  let userId: string | null = null;
  if (!isSimpleAdmin) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const sessionQuery = supabase
    .from("mini_diagnosis_sessions")
    .select("id,user_id,set_id,status,current_step,responses,targets")
    .eq("id", id);
  const { data: session, error: sessionError } = isSimpleAdmin
    ? await sessionQuery.single()
    : await sessionQuery.eq("user_id", userId!).single();
  if (sessionError || !session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  const prev = Array.isArray(session.responses) ? session.responses : [];
  const alreadySubmitted = prev.find((row: any) => row.step_index === body.stepIndex);
  const alreadyComplete = session.status === "completed" || prev.length >= MINI_DIAGNOSIS_STEP_COUNT;

  if (alreadySubmitted && body.stepIndex < session.current_step) {
    return NextResponse.json({
      ok: true,
      complete: alreadyComplete,
      stepScore: Number(alreadySubmitted.score ?? 0),
      stepIndex: body.stepIndex,
      taskType: String(alreadySubmitted.task_type ?? ""),
      alreadyProcessed: true,
    });
  }

  if (session.status !== "in_progress") {
    if (alreadySubmitted) {
      return NextResponse.json({
        ok: true,
        complete: true,
        stepScore: Number(alreadySubmitted.score ?? 0),
        stepIndex: body.stepIndex,
        taskType: String(alreadySubmitted.task_type ?? ""),
        alreadyProcessed: true,
      });
    }
    return NextResponse.json({ error: "Session already closed" }, { status: 400 });
  }
  if (session.current_step !== body.stepIndex) {
    return NextResponse.json({ error: `Invalid step order. Expected step ${session.current_step}` }, { status: 409 });
  }

  const { data: setItems, error: setItemsError } = await supabase
    .from("mini_diagnosis_set_items")
    .select("step_index,task_type,time_limit_sec,rest_after_step_sec,content,correct_answer,is_ai_graded")
    .eq("set_id", session.set_id)
    .order("step_index", { ascending: true });
  if (setItemsError || !setItems) {
    return NextResponse.json({ error: "Set items not found" }, { status: 404 });
  }

  const step = setItems.find((item: any) => item.step_index === body.stepIndex);
  if (!step) return NextResponse.json({ error: "Step not found in set" }, { status: 400 });

  if (prev.some((row: any) => row.step_index === body.stepIndex)) {
    const submittedRow = prev.find((row: any) => row.step_index === body.stepIndex);
    return NextResponse.json({
      ok: true,
      complete: alreadyComplete,
      stepScore: Number(submittedRow?.score ?? 0),
      stepIndex: body.stepIndex,
      taskType: String(submittedRow?.task_type ?? step.task_type),
      alreadyProcessed: true,
    });
  }

  let scored: Awaited<ReturnType<typeof scoreMiniDiagnosisAnswer>>;
  try {
    scored = await scoreMiniDiagnosisAnswer({
      req,
      taskType: step.task_type,
      answer: body.answer,
      correct: step.correct_answer,
      step,
    });
  } catch (error) {
    console.error("[mini-diagnosis-submit-step] AI grading failed; step not recorded", error);
    return NextResponse.json(
      {
        error:
          "ระบบตรวจคะแนนขัดข้องชั่วคราว คำตอบของคุณยังไม่ถูกบันทึก กรุณากดส่งอีกครั้งในอีกสักครู่ (AI grading is temporarily unavailable — your answer was not saved, please submit again shortly.)",
      },
      { status: 503 },
    );
  }
  const next = [
    ...prev,
    {
      step_index: body.stepIndex,
      task_type: step.task_type,
      answer: body.answer,
      score: scored.score,
      review: scored.review ?? null,
    },
  ];
  const isComplete = next.length >= MINI_DIAGNOSIS_STEP_COUNT;
  const patch: Record<string, unknown> = {
    responses: next,
    current_step: Math.min(MINI_DIAGNOSIS_STEP_COUNT, body.stepIndex + 1),
  };
  if (isComplete) {
    patch.status = "completed";
    patch.completed_at = new Date().toISOString();
  }

  const { data: updatedSession, error: updateError } = await supabase
    .from("mini_diagnosis_sessions")
    .update(patch)
    .eq("id", id)
    .eq("status", "in_progress")
    .eq("current_step", body.stepIndex)
    .select("id")
    .maybeSingle();
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
  if (!updatedSession) {
    return NextResponse.json({ error: "Session changed during submit. Please reload." }, { status: 409 });
  }

  if (isComplete) {
    const { scoreBreakdown, ...fields } = buildMiniDiagnosisResultFields(next);

    const { error: resultErr } = await supabase.from("mini_diagnosis_results").upsert({
      session_id: session.id,
      user_id: isSimpleAdmin ? String(session.user_id) : String(userId),
      set_id: session.set_id,
      ...fields,
      report_payload: {
        responses: next,
        scoreBreakdown,
      },
    });
    if (resultErr) {
      return NextResponse.json({ error: `Result creation failed: ${resultErr.message}` }, { status: 500 });
    }
  }

  return NextResponse.json({
    ok: true,
    complete: isComplete,
    stepScore: scored.score,
    stepIndex: body.stepIndex,
    taskType: step.task_type,
  });
}
