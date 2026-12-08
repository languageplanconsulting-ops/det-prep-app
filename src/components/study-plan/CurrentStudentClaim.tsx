"use client";

import { useEffect, useState } from "react";

import { getBrowserSupabase } from "@/lib/supabase-browser";

const NAVY = "#004AAD";
const SANS = "'IBM Plex Sans Thai', sans-serif";

/**
 * For Duolingo Fast Track students who already paid for the course but whose app account is still free.
 * Submits to the existing Fast Track request queue (Admin → VIP course access → Pending Fast Track),
 * which notifies the admin; the team verifies the enrollment and sends the password.
 */
export default function CurrentStudentClaim() {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<null | { email: string; already: boolean }>(null);

  // Most students sign up for the app with the same email as the course, so start from it.
  useEffect(() => {
    void (async () => {
      const { data } = (await getBrowserSupabase()?.auth.getUser()) ?? { data: { user: null } };
      const u = data.user;
      if (u?.email && !u.is_anonymous) setEmail((cur) => cur || u.email!);
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const em = email.trim();
    if (!em.includes("@")) return setErr("กรุณากรอกอีเมลให้ถูกต้อง");
    if (!name.trim()) return setErr("กรุณากรอกชื่อ");
    setBusy(true);
    try {
      const res = await fetch("/api/enrollment/fast-track-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: em, fullName: name.trim(), source: "study_plan_report" }),
      });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; alreadyPending?: boolean; error?: string };
      if (!res.ok || !j.ok) throw new Error(j.error || "failed");
      setDone({ email: em.toLowerCase(), already: !!j.alreadyPending });
    } catch {
      setErr("ส่งไม่สำเร็จ ลองอีกครั้ง หรือทักพี่ดอยใน LINE");
    } finally {
      setBusy(false);
    }
  };

  const input: React.CSSProperties = {
    width: "100%", boxSizing: "border-box", border: "1.5px solid #d8dfea", borderRadius: 10,
    padding: "11px 12px", fontSize: 15, fontFamily: SANS, background: "#fff", color: "#1a1a2e",
  };

  return (
    <div id="already-student" style={{ margin: "0 14px 16px", background: "#f4f8ff", border: `1.5px solid #cfdcf3`, borderRadius: 12, padding: 14, fontFamily: SANS, scrollMarginTop: 80 }}>
      {done ? (
        <div style={{ textAlign: "center", padding: "6px 0" }}>
          <div style={{ fontSize: 30 }} aria-hidden>✅</div>
          <div style={{ fontSize: 15, fontWeight: 600, color: "#0f6e56", marginTop: 6 }}>
            {done.already ? "เราได้รับคำขอของอีเมลนี้แล้ว" : "ได้รับคำขอแล้ว"}
          </div>
          <div style={{ fontSize: 13, color: "#3a4254", marginTop: 6, lineHeight: 1.6 }}>
            ทีมงานจะตรวจรายชื่อนักเรียนคอร์ส แล้วส่งรหัสผ่านไปที่<br />
            <b style={{ wordBreak: "break-all" }}>{done.email}</b>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#1a1a2e" }}>เป็นนักเรียนคอร์ส Duolingo Fast Track อยู่แล้ว?</div>
          <div style={{ fontSize: 12.5, color: "#3a4254", marginTop: 4, lineHeight: 1.6 }}>
            แต่แอปยังล็อกอยู่ — กรอกอีเมลที่ใช้สมัครคอร์สกับชื่อ แล้วเราจะส่งรหัสผ่านให้ทางอีเมลเลย
          </div>
          <label style={{ display: "block", fontSize: 12, color: "#5b6472", marginTop: 12, marginBottom: 4 }}>อีเมลที่ใช้สมัครคอร์ส</label>
          <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" style={input} />
          <label style={{ display: "block", fontSize: 12, color: "#5b6472", marginTop: 10, marginBottom: 4 }}>ชื่อ</label>
          <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="ชื่อ-นามสกุล" style={input} />
          {err ? <div style={{ fontSize: 12.5, color: "#b42318", marginTop: 8 }}>{err}</div> : null}
          <button type="submit" disabled={busy} style={{ display: "block", width: "100%", marginTop: 12, background: NAVY, color: "#fff", border: "none", borderRadius: 10, padding: 12, fontSize: 15, fontWeight: 600, fontFamily: SANS, cursor: "pointer", opacity: busy ? 0.7 : 1 }}>
            {busy ? "กำลังส่ง…" : "ขอรหัสผ่านเข้าแอป →"}
          </button>
        </form>
      )}
    </div>
  );
}
