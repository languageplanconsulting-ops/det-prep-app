"use client";

import { useState } from "react";
import Link from "next/link";

import type { Plan, PlanItem } from "@/lib/study-plan/plan";
import type { SkillKey } from "@/lib/study-plan/diagnostic";
import { COURSE_SKILLS, FAST_TRACK, courseGroups } from "@/lib/study-plan/fast-track-course";

import CurrentStudentClaim from "./CurrentStudentClaim";

const TH: Record<SkillKey, string> = { reading: "อ่าน", listening: "ฟัง", speaking: "พูด", writing: "เขียน" };
const NAVY = "#004AAD";

// Per-skill destinations + the "learn the technique first" mini-lesson.
// Routes verified against src/app/practice/*. Lesson ids exist in src/lib/mini-study/content.ts.
type SkillCta = {
  practiceHref: string;
  practiceLabel: string;
  lessonHref: string;
  lessonLabel: string;
  introTh: string;
  recommend: "lesson" | "practice";
};

const SKILL_CTA: Record<SkillKey, SkillCta> = {
  reading: {
    practiceHref: "/practice/comprehension/reading",
    practiceLabel: "ฝึกอ่านจับใจความ",
    lessonHref: "/practice/mini-study/session-14",
    lessonLabel: "เทคนิคจับ Main idea",
    introTh: "อ่านจับใจความ ไม่ใช่ท่องศัพท์ — ฝึกจากบทความจริงแล้วตอบคำถาม ถ้าอยากได้เทคนิคเร็ว ๆ มีบทเรียนสั้นให้ด้วย",
    recommend: "practice",
  },
  listening: {
    practiceHref: "/practice/literacy/dictation",
    practiceLabel: "ไปฝึก Dictation",
    lessonHref: "/practice/mini-study/session-2",
    lessonLabel: "เทคนิคฟังจับไวยากรณ์ (เร็ว)",
    introTh: "คนที่อ่อนการฟัง ให้ฝึก Dictation — ฝึกฟังแล้วจับไวยากรณ์ (-ed / -s / passive) ไม่ใช่แค่ฟังศัพท์ มีบทเรียนสั้นสอนเทคนิคเร็ว ๆ ก่อนลงมือ",
    recommend: "lesson",
  },
  speaking: {
    practiceHref: "/practice/production/read-and-speak",
    practiceLabel: "ไปฝึก Read & Speak",
    lessonHref: "/practice/mini-study/session-5",
    lessonLabel: "เรียนแพตเทิร์นการพูดก่อน",
    introTh: "ก่อนลองพูด เรียนเทคนิค + แพตเทิร์นการพูดที่ใช้ได้จริงก่อน แล้วค่อยไปฝึก Read & Speak จะพูดได้ลื่นและตรงโจทย์กว่า",
    recommend: "lesson",
  },
  writing: {
    practiceHref: "/practice/production/read-and-write",
    practiceLabel: "ไปฝึก Read & Write",
    lessonHref: "/practice/mini-study/session-16",
    lessonLabel: "เรียนแพตเทิร์นการเขียนก่อน",
    introTh: "ก่อนลองเขียน มีบทเรียนสั้นสอนแพตเทิร์น + จุดที่มักผิดบ่อย แล้วค่อยไปฝึก Read & Write จะเขียนได้ตรงเกณฑ์กว่า",
    recommend: "lesson",
  },
};

function ModalButton({
  href,
  children,
  primary,
  locked,
}: {
  href: string;
  children: React.ReactNode;
  primary?: boolean;
  locked?: boolean;
}) {
  return (
    <Link
      href={href}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        textDecoration: "none",
        borderRadius: 11,
        padding: "12px 14px",
        fontSize: 14,
        fontWeight: 500,
        border: primary ? "none" : `1.5px solid ${locked ? "#e3c98a" : "#cdd6e6"}`,
        background: primary ? NAVY : locked ? "#fff7df" : "#fff",
        color: primary ? "#fff" : locked ? "#7a5e00" : NAVY,
      }}
    >
      {children}
    </Link>
  );
}

function StartModal({
  skill,
  freeUser,
  onClose,
}: {
  skill: SkillKey;
  freeUser: boolean;
  onClose: () => void;
}) {
  const cta = SKILL_CTA[skill];
  const lessonFirst = cta.recommend === "lesson";

  const lessonBtn = freeUser ? (
    <ModalButton href="/pricing" locked>
      🔒 {cta.lessonLabel} · สำหรับสมาชิก
    </ModalButton>
  ) : (
    <ModalButton href={cta.lessonHref} primary={lessonFirst}>
      📘 เรียนเทคนิคก่อน — {cta.lessonLabel}
    </ModalButton>
  );

  const practiceBtn = (
    <ModalButton href={cta.practiceHref} primary={!lessonFirst}>
      ▶ {cta.practiceLabel}
    </ModalButton>
  );

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "rgba(20,28,46,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 18,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 360,
          background: "#fff",
          borderRadius: 16,
          overflow: "hidden",
          fontFamily: "'IBM Plex Sans Thai', sans-serif",
          boxShadow: "0 24px 60px -20px rgba(16,24,40,0.5)",
        }}
      >
        <div style={{ background: NAVY, color: "#fff", padding: "13px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 15, fontWeight: 500 }}>เริ่มฝึก{TH[skill]}</span>
          <button onClick={onClose} aria-label="ปิด" style={{ background: "transparent", border: "none", color: "#cfe0f7", fontSize: 18, cursor: "pointer", lineHeight: 1 }}>×</button>
        </div>
        <div style={{ padding: 16 }}>
          <p style={{ fontSize: 13, lineHeight: 1.6, color: "#3a4254", margin: 0 }}>{cta.introTh}</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 14 }}>
            {lessonFirst ? (
              <>
                {lessonBtn}
                {practiceBtn}
              </>
            ) : (
              <>
                {practiceBtn}
                {lessonBtn}
              </>
            )}
          </div>
          {freeUser ? (
            <p style={{ fontSize: 11, color: "#9aa1ad", textAlign: "center", marginTop: 11, marginBottom: 0 }}>
              บทเรียนสั้นสอนเทคนิคเป็นสิทธิ์สมาชิก — ปลดล็อกเพื่อเรียนแพตเทิร์นก่อนฝึก
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// Informative, not salesy: what the real course teaches for THIS weakness, with real lesson counts/hours.
function CourseBox({ item }: { item: PlanItem }) {
  const skill = COURSE_SKILLS[item.skill];
  const groups = courseGroups(item.skill, item.courseGroups);
  return (
    <a
      href={FAST_TRACK.lessonsUrl}
      target="_blank"
      rel="noopener noreferrer"
      style={{ display: "block", marginTop: 10, padding: "10px 11px", borderRadius: 10, background: "#f7f9fc", border: "1px solid #e3e8f0", textDecoration: "none", color: "#1a1a2e" }}
    >
      <div style={{ fontSize: 11.5, fontWeight: 600, color: NAVY }}>📘 บทที่สอนจุดนี้ในคอร์ส Fast Track</div>
      <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
        {groups.map((g) => (
          <div key={g.key} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, color: "#3a4254" }}>
            <span>• {g.titleTh}</span>
            <span style={{ flexShrink: 0, color: "#5b6472" }}>{g.lessons} บท</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 8, paddingTop: 7, borderTop: "1px dashed #d8dfea", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "2px 8px", fontSize: 11.5, color: "#5b6472" }}>
        <span style={{ whiteSpace: "nowrap" }}>{skill.labelEn} ทั้งหมด {skill.lessons} บท · {skill.hours} ชม.</span>
        <span style={{ color: NAVY, fontWeight: 600, whiteSpace: "nowrap" }}>ดูรายการบท ↗</span>
      </div>
    </a>
  );
}

function Item({ item, index, onStart }: { item: PlanItem; index: number; onStart: (skill: SkillKey) => void }) {
  const active = !item.locked;
  const muted = "#5b6472";
  return (
    <div style={{ display: "flex", gap: 10, padding: 12, borderRadius: 12, background: active ? "#f4f8ff" : "#fff", border: active ? `2px solid ${NAVY}` : "1px solid #e3e8f0" }}>
      <div style={{ flexShrink: 0, width: 26, height: 26, borderRadius: "50%", background: active ? NAVY : "#d3d7df", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 500 }}>
        {index + 1}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 500, color: "#1a1a2e" }}>
            {TH[item.skill]} <span style={{ color: active ? "#993c1d" : muted, fontWeight: 400 }}>(จาก {item.fromScore})</span>
          </div>
          <div style={{ flexShrink: 0, color: active ? NAVY : "#9aa1ad", fontSize: 14 }}>{active ? "▶" : "🔒"}</div>
        </div>
        <div style={{ fontSize: 12, color: active ? "#993c1d" : muted, marginTop: 2 }}>{item.whyTh}</div>
        <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 8 }}>ฝึกในแอปนี้</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 4, alignItems: "center" }}>
          {item.modules.map((m) => (
            <span key={m.id} style={{ fontSize: 11, background: active ? "#e7eefb" : "#eef0f3", color: active ? NAVY : muted, borderRadius: 6, padding: "3px 8px" }}>
              {m.titleTh}
            </span>
          ))}
        </div>
        {active ? (
          <button
            onClick={() => onStart(item.skill)}
            style={{ marginTop: 10, background: NAVY, color: "#fff", border: "none", borderRadius: 9, padding: "9px 16px", fontSize: 13, fontWeight: 500, cursor: "pointer" }}
          >
            เริ่มเลย →
          </button>
        ) : (
          <div style={{ marginTop: 6, fontSize: 11, color: "#9aa1ad" }}>
            🔒 แบบฝึกส่วนนี้เปิดให้นักเรียนคอร์ส ·{" "}
            <a href="#already-student" style={{ color: NAVY, fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap" }}>เป็นนักเรียนคอร์สแล้ว?</a>
          </div>
        )}
        <CourseBox item={item} />
      </div>
    </div>
  );
}

// One factual summary of the course, built from THIS learner's plan (their skills, in their order, their gap).
function CourseSummary({ plan }: { plan: Plan }) {
  const gap = plan.target - plan.predicted;
  const row = { display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "#3a4254", padding: "5px 0", borderBottom: "1px solid #eef1f6" } as const;
  const fact = { display: "flex", gap: 7, fontSize: 12.5, color: "#3a4254", lineHeight: 1.5 } as const;
  return (
    <div style={{ margin: "0 14px 16px", background: "#fff", border: "1px solid #e3e8f0", borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 14, fontWeight: 600, color: "#1a1a2e" }}>ถ้าอยากเรียนตามแผนนี้กับผู้สอน</div>
      <div style={{ fontSize: 12, color: "#5b6472", marginTop: 3 }}>คอร์ส {FAST_TRACK.name} สอนทุกทักษะในแผนของคุณ ตามลำดับเดียวกัน</div>

      <div style={{ marginTop: 10 }}>
        {plan.items.map((it) => {
          const c = COURSE_SKILLS[it.skill];
          return (
            <div key={it.skill} style={row}>
              <span>{TH[it.skill]} <span style={{ color: "#94a3b8" }}>({c.labelEn})</span></span>
              <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{c.lessons} บท · {c.hours} ชม.</span>
            </div>
          );
        })}
        <div style={{ ...row, borderBottom: "none", color: "#5b6472" }}>
          <span>+ ภาพรวมข้อสอบ และ {FAST_TRACK.finale.titleTh}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 600, color: "#1a1a2e", paddingTop: 6, borderTop: "1px solid #d8dfea" }}>
          <span>รวม</span>
          <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{FAST_TRACK.totalLessons} บท · ~{Math.round(FAST_TRACK.totalHours)} ชม.</span>
        </div>
      </div>

      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={fact}><span>✓</span><span>{FAST_TRACK.accessTh} — ข้อที่ล็อกในแผนนี้เปิดหมด</span></div>
        {gap > 0 ? (
          <div style={fact}><span>✓</span><span>คุณห่างเป้า {gap} คะแนน · นักเรียนส่วนใหญ่ของคอร์สเพิ่ม {FAST_TRACK.typicalGainTh} ใน 1–6 เดือน</span></div>
        ) : null}
        <div style={fact}><span>✓</span><span>สอนโดยพี่ดอย (DET 155/160) · คะแนนไม่เพิ่ม เรียนใหม่ฟรี</span></div>
      </div>

      <a href={FAST_TRACK.url} target="_blank" rel="noopener noreferrer" style={{ display: "block", marginTop: 14, background: NAVY, color: "#fff", textDecoration: "none", borderRadius: 10, padding: 11, fontSize: 14, fontWeight: 500, textAlign: "center" }}>
        ดูรายละเอียดคอร์ส ↗
      </a>
      <a href={FAST_TRACK.trialUrl} target="_blank" rel="noopener noreferrer" style={{ display: "block", marginTop: 8, background: "#fff", color: NAVY, textDecoration: "none", border: "1.5px solid #cdd6e6", borderRadius: 10, padding: 10, fontSize: 13.5, fontWeight: 500, textAlign: "center" }}>
        ลองเรียนฟรีก่อน (3 บท) ↗
      </a>
      <div style={{ marginTop: 8, fontSize: 11.5, color: "#94a3b8", textAlign: "center" }}>ค่าเรียน {FAST_TRACK.priceTh}</div>
    </div>
  );
}

export default function StudyPlanView({ plan, freeUser = false }: { plan: Plan; freeUser?: boolean }) {
  const [modalSkill, setModalSkill] = useState<SkillKey | null>(null);

  return (
    <div id="study-plan-section" style={{ maxWidth: 360, margin: "0 auto", background: "#fff", borderRadius: 14, overflow: "hidden", border: "1px solid #e3e8f0", fontFamily: "'IBM Plex Sans Thai', sans-serif" }}>
      <div style={{ background: NAVY, color: "#fff", padding: "14px 16px" }}>
        <div style={{ fontSize: 15, fontWeight: 500 }}>แผนเรียนเฉพาะคุณ</div>
        <div style={{ fontSize: 12, color: "#cfe0f7", marginTop: 2 }}>จาก {plan.predicted} → เป้าหมาย {plan.target} · เรียงจากจุดอ่อนที่สุดก่อน</div>
      </div>
      <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
        {plan.items.map((it, i) => (
          <Item key={it.skill} item={it} index={i} onStart={setModalSkill} />
        ))}
        <a
          href={FAST_TRACK.lessonsUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: "flex", gap: 10, padding: 12, border: "1px solid #ead9a6", borderRadius: 12, background: "#fcf6e6", textDecoration: "none" }}
        >
          <div style={{ flexShrink: 0, width: 26, height: 26, borderRadius: "50%", background: "#FFCC00", color: "#5a4600", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>⚑</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 500, color: "#1a1a2e" }}>เส้นชัย: {plan.finishLine.titleTh}</div>
            <div style={{ fontSize: 11.5, color: "#7a5e00", marginTop: 3 }}>
              ในคอร์ส: {FAST_TRACK.finale.titleTh} · <span style={{ whiteSpace: "nowrap" }}>{FAST_TRACK.finale.lessons} บท · {FAST_TRACK.finale.durationTh} ↗</span>
            </div>
          </div>
        </a>
      </div>
      {freeUser ? <CourseSummary plan={plan} /> : null}
      {freeUser ? <CurrentStudentClaim /> : null}

      {modalSkill ? <StartModal skill={modalSkill} freeUser={freeUser} onClose={() => setModalSkill(null)} /> : null}
    </div>
  );
}
