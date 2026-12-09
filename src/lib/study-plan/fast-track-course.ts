// The real Duolingo Fast Track course on language-plan.com (Thinkific), as the study plan shows it.
// Numbers are copied from the public course page's "#lessons" curriculum (2026-12-08).
// When the course curriculum changes, update this file to match the page.

import type { SkillKey } from "./diagnostic";

export const FAST_TRACK = {
  name: "Duolingo Fast Track",
  url: "https://www.language-plan.com/courses/duolingo-fast-track",
  lessonsUrl: "https://www.language-plan.com/courses/duolingo-fast-track#lessons",
  trialUrl: "https://www.language-plan.com/courses/duolingotrial",
  priceTh: "฿4,990",
  accessTh: "ใช้แอปนี้ครบทุกส่วน 6 เดือน",
  typicalGainTh: "+15–30",
  totalLessons: 68,
  totalHours: 24.6,
  finale: { titleTh: "Guide ทำข้อสอบจริง (จำลองสอบเต็ม)", lessons: 3, durationTh: "54 นาที" },
} as const;

export type CourseGroupKey =
  | "w-photo" | "w-essay" | "w-followup"
  | "s-photo" | "s-topics" | "s-interactive"
  | "r-ctest" | "r-realwords" | "r-interactive" | "r-vocab"
  | "l-listentype" | "l-conversation";

export type CourseGroup = { key: CourseGroupKey; titleTh: string; lessons: number };

export const COURSE_SKILLS: Record<SkillKey, { labelEn: string; lessons: number; hours: number; groups: CourseGroup[] }> = {
  reading: {
    labelEn: "Reading", lessons: 24, hours: 9.5,
    groups: [
      { key: "r-ctest", titleTh: "C-Test (Read and Complete) รูปแบบใหม่ 2026", lessons: 7 },
      { key: "r-realwords", titleTh: "Select Real English Words", lessons: 4 },
      { key: "r-interactive", titleTh: "Interactive Reading ถึงระดับ Hard", lessons: 7 },
      { key: "r-vocab", titleTh: "ศัพท์ C1 + Phrasal Verbs", lessons: 6 },
    ],
  },
  writing: {
    labelEn: "Writing", lessons: 15, hours: 5.6,
    groups: [
      { key: "w-photo", titleTh: "Write About the Photo", lessons: 3 },
      { key: "w-essay", titleTh: "Short Essays 3 แบบ + คลังศัพท์ 130+", lessons: 9 },
      { key: "w-followup", titleTh: "Follow-up Response", lessons: 2 },
    ],
  },
  speaking: {
    labelEn: "Speaking", lessons: 14, hours: 4.8,
    groups: [
      { key: "s-photo", titleTh: "Speak About the Photo", lessons: 3 },
      { key: "s-topics", titleTh: "Read / Listen, then Speak — 8 หัวข้อที่ออกบ่อย", lessons: 7 },
      { key: "s-interactive", titleTh: "Interactive Speaking (ใหม่ 2026)", lessons: 4 },
    ],
  },
  listening: {
    labelEn: "Listening", lessons: 9, hours: 3.2,
    groups: [
      { key: "l-listentype", titleTh: "Listen and Type ไล่ระดับ 100 → 120", lessons: 6 },
      { key: "l-conversation", titleTh: "Interactive Conversation + Summary", lessons: 3 },
    ],
  },
};

export function courseGroups(skill: SkillKey, keys: CourseGroupKey[]): CourseGroup[] {
  return COURSE_SKILLS[skill].groups.filter((g) => keys.includes(g.key));
}
