"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { MiniWritePhotoStep } from "@/components/mini-diagnosis/steps/MiniWritePhotoStep";
import { GradingOverlay, MascotTip, SoftCard } from "@/components/mini-diagnosis/steps/ui";
import { getBrowserSupabase } from "@/lib/supabase-browser";

type State =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: "wrongAccount"; email: string | null }
  | { kind: "done" }
  | { kind: "error"; message: string }
  | { kind: "ready"; content: Record<string, unknown> };

/**
 * One-step redo of "write about the photo" for a learner whose photo never
 * loaded. Only opens when an admin voided that step; after grading it sends
 * the learner straight back to their report with the recalculated score.
 */
export function RedoPhotoClient({ sessionId }: { sessionId: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const resultsHref = `/mini-diagnosis/results/${sessionId}`;
  const here = `${resultsHref}/photo`;

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(`/api/mini-diagnosis/results/${sessionId}/report`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (res.status === 401) return setState({ kind: "login" });
        if (res.status === 404) {
          // Signed in, but this result belongs to another account (or a trial session).
          const { data } = (await getBrowserSupabase()?.auth.getUser()) ?? { data: { user: null } };
          const u = data.user;
          return setState({ kind: "wrongAccount", email: u && !u.is_anonymous ? (u.email ?? null) : null });
        }
        const json = (await res.json().catch(() => ({}))) as {
          result?: { report_payload?: { responses?: Array<{ task_type: string; step_index: number; voided?: boolean }> } };
          stepItems?: Array<{ step_index: number; task_type: string; content: Record<string, unknown> }>;
          error?: string;
        };
        if (!res.ok || !json.result) {
          return setState({ kind: "error", message: json.error ?? "โหลดข้อมูลไม่สำเร็จ" });
        }
        const photo = json.result.report_payload?.responses?.find((r) => r.task_type === "write_about_photo");
        if (!photo?.voided) return setState({ kind: "done" });
        const step = json.stepItems?.find((s) => s.step_index === photo.step_index);
        if (!step) return setState({ kind: "error", message: "ไม่พบข้อนี้ในชุดแบบทดสอบ" });
        setState({ kind: "ready", content: step.content ?? {} });
      } catch {
        setState({ kind: "error", message: "โหลดข้อมูลไม่สำเร็จ กรุณารีโหลดหน้า" });
      }
    })();
  }, [sessionId]);

  const submit = async (answer: unknown) => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`/api/mini-diagnosis/results/${sessionId}/redo-photo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ text: (answer as { text?: string })?.text ?? "" }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setSubmitError(json.error ?? "ส่งไม่สำเร็จ กรุณาลองอีกครั้ง");
        setSubmitting(false);
        return;
      }
      window.location.assign(resultsHref);
    } catch {
      setSubmitError("ส่งไม่สำเร็จ กรุณาลองอีกครั้ง");
      setSubmitting(false);
    }
  };

  const switchAccount = async () => {
    try {
      await getBrowserSupabase()?.auth.signOut();
    } finally {
      window.location.href = `/login?redirect=${encodeURIComponent(here)}`;
    }
  };

  const bigButton =
    "mt-4 inline-flex w-full items-center justify-center rounded-xl bg-ep-blue px-4 py-3.5 text-base font-bold text-white";

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-4 pb-10 pt-6">
      <div className="mx-auto max-w-xl space-y-4">
        {state.kind === "loading" ? (
          <p className="pt-10 text-center text-sm font-semibold text-slate-500">กำลังโหลด…</p>
        ) : null}

        {state.kind === "login" ? (
          <SoftCard className="text-center">
            <p className="text-3xl">🖼️</p>
            <p className="mt-2 text-lg font-bold text-slate-900">เข้าสู่ระบบก่อน เพื่อทำข้อเขียนบรรยายภาพ</p>
            <p className="mt-1 text-sm text-slate-500">ใช้อีเมลเดียวกับตอนทำ Mini Diagnosis</p>
            <Link href={`/login?redirect=${encodeURIComponent(here)}`} className={bigButton}>
              เข้าสู่ระบบ →
            </Link>
          </SoftCard>
        ) : null}

        {state.kind === "wrongAccount" ? (
          <SoftCard className="text-center">
            <p className="text-3xl">🔑</p>
            <p className="mt-2 text-lg font-bold text-slate-900">ผลนี้อยู่ในอีกบัญชีหนึ่ง</p>
            <p className="mt-1 text-sm text-slate-500">
              {state.email ? `ตอนนี้คุณเข้าสู่ระบบด้วย ${state.email} — ` : ""}
              เข้าสู่ระบบด้วยอีเมลที่ใช้ทำ Mini Diagnosis
            </p>
            <button type="button" onClick={() => void switchAccount()} className={bigButton}>
              เปลี่ยนบัญชี →
            </button>
          </SoftCard>
        ) : null}

        {state.kind === "done" ? (
          <SoftCard className="text-center">
            <p className="text-3xl">✅</p>
            <p className="mt-2 text-lg font-bold text-slate-900">ข้อนี้ทำเรียบร้อยแล้ว</p>
            <Link href={resultsHref} className={bigButton}>
              ดูผลของฉัน →
            </Link>
          </SoftCard>
        ) : null}

        {state.kind === "error" ? (
          <SoftCard className="text-center">
            <p className="text-sm font-semibold text-rose-600">{state.message}</p>
            <Link href={resultsHref} className={bigButton}>
              ดูผลของฉัน →
            </Link>
          </SoftCard>
        ) : null}

        {state.kind === "ready" ? (
          <>
            <MascotTip
              text="ขอโทษด้วยครับ ครั้งก่อนรูปโหลดไม่ขึ้นจากฝั่งระบบของเรา"
              sub="ทำข้อนี้ข้อเดียว (~1 นาที) แล้วระบบจะคำนวณคะแนนใหม่ให้ทันที ข้ออื่นไม่ต้องทำใหม่"
            />
            {submitError ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-600">{submitError}</p>
            ) : null}
            <MiniWritePhotoStep content={state.content} submitting={submitting} onSubmit={submit} />
            {submitting ? <GradingOverlay kind="Writing" /> : null}
          </>
        ) : null}
      </div>
    </main>
  );
}
