import Link from "next/link";

import DiagnosticReportView from "@/components/study-plan/DiagnosticReportView";
import StudyPlanView from "@/components/study-plan/StudyPlanView";
import type { Report } from "@/lib/study-plan/diagnostic";
import { generatePlan } from "@/lib/study-plan/plan";
import { createServiceRoleSupabase } from "@/lib/supabase-admin";
import { createRouteHandlerSupabase } from "@/lib/supabase-route";

import { SwitchAccountButton } from "./SwitchAccountButton";

export const dynamic = "force-dynamic";

const NAVY = "#004AAD";
const SANS = "'IBM Plex Sans Thai', sans-serif";

// People reach this page from a link (often in an email, on their phone, not logged in).
// Every dead end shows ONE big button that fixes it. Keep these screens short.
function Gate({ icon, title, text, children }: { icon: string; title: React.ReactNode; text: React.ReactNode; children: React.ReactNode }) {
  return (
    <main style={{ minHeight: "75vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#eef2f7", padding: "32px 16px", fontFamily: SANS }}>
      <div style={{ width: "100%", maxWidth: 380, background: "#fff", borderRadius: 20, padding: "32px 24px", textAlign: "center", boxShadow: "0 18px 40px -24px rgba(16,24,40,.35)" }}>
        <div style={{ fontSize: 44, lineHeight: 1 }} aria-hidden>{icon}</div>
        <h1 style={{ margin: "16px 0 8px", fontSize: 21, fontWeight: 700, color: "#0f172a", lineHeight: 1.4 }}>{title}</h1>
        <p style={{ margin: "0 0 24px", fontSize: 15, lineHeight: 1.6, color: "#475569" }}>{text}</p>
        {children}
      </div>
    </main>
  );
}

const bigButton: React.CSSProperties = {
  display: "block", width: "100%", boxSizing: "border-box", background: NAVY, color: "#fff", border: "none",
  borderRadius: 14, padding: "16px 20px", fontSize: 17, fontWeight: 700, textDecoration: "none",
  cursor: "pointer", fontFamily: SANS, boxShadow: "0 12px 26px -12px rgba(0,74,173,.7)",
};

export default async function StudyPlanResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const here = `/study-plan/result/${id}`;
  const loginHref = `/login?redirect=${encodeURIComponent(here)}`;

  const supabase = await createRouteHandlerSupabase();
  const { data: { user } } = await supabase.auth.getUser();

  const loginFirst = (
    <Gate icon="📊" title={<>เข้าสู่ระบบก่อน เพื่อดูผลวิเคราะห์ <span style={{ whiteSpace: "nowrap" }}>Mini Test</span> ของคุณ</>} text="ใช้อีเมลเดียวกับตอนทำแบบทดสอบ">
      <Link href={loginHref} style={bigButton}>เข้าสู่ระบบ →</Link>
      <p style={{ margin: "14px 0 0", fontSize: 13, color: "#94a3b8" }}>เข้าสู่ระบบเสร็จ ระบบจะพากลับมาที่ผลของคุณทันที</p>
    </Gate>
  );

  // Not logged in: one button to log in, then straight back here.
  if (!user) return loginFirst;

  const { data: row } = await supabase.from("study_plan_results").select("report").eq("id", id).maybeSingle();

  if (!row?.report) {
    // A throwaway anonymous session (mini-diagnosis trial) isn't a real account — just ask them to log in.
    if (user.is_anonymous) return loginFirst;
    // RLS hides other people's results, so "not found" can mean "this is someone else's".
    // Check (id + owner only, never the content) to tell the learner what to actually do.
    const { data: exists } = await createServiceRoleSupabase()
      .from("study_plan_results").select("id").eq("id", id).maybeSingle();

    if (exists) {
      return (
        <Gate icon="🔑" title="ผลนี้อยู่ในอีกบัญชีหนึ่ง" text={<>ตอนนี้คุณใช้บัญชี <b>{user.email ?? "อื่น"}</b> อยู่<br />กดปุ่มด้านล่าง แล้วเข้าสู่ระบบด้วยอีเมลที่ใช้ตอนทำแบบทดสอบ</>}>
          <SwitchAccountButton loginHref={loginHref} style={bigButton} />
        </Gate>
      );
    }
    return (
      <Gate icon="🔍" title="ไม่พบผลแบบทดสอบนี้" text="ลิงก์อาจไม่ครบหรือพิมพ์ผิด ดูแผนการเรียนของคุณได้ที่ปุ่มด้านล่าง">
        <Link href="/study-plan" style={bigButton}>ไปหน้าแผนการเรียน →</Link>
      </Gate>
    );
  }

  const report = row.report as Report;
  const { data: prof } = await supabase.from("profiles").select("tier").eq("id", user.id).single();
  const freeUser = ((prof?.tier as string | undefined) ?? "free") === "free";
  const plan = generatePlan(report, { freeUser });

  return (
    <main style={{ minHeight: "100vh", background: "#eef2f7", padding: "24px 16px", display: "flex", flexDirection: "column", gap: 20, alignItems: "center" }}>
      <DiagnosticReportView report={report} />
      <StudyPlanView plan={plan} freeUser={freeUser} />
    </main>
  );
}
