/**
 * Checks the class vocabulary shown in writing/speaking practice.
 *
 *   npx tsx scripts/verify-class-vocab.ts             # data + matching rules
 *   npx tsx scripts/verify-class-vocab.ts --live      # also: lessons exist and are published
 *   npx tsx scripts/verify-class-vocab.ts --list      # print the pick for every prompt
 *   … --bank content-bank-backup.json                 # include every prompt in a content-bank export
 *
 * --live only reads the database (needs .env.local).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  CLASS_LESSONS,
  CLASS_VOCAB_FALLBACK,
  CLASS_VOCAB_SETS,
  type ClassVocabTask,
} from "../src/lib/class-vocab/data";
import { suggestClassVocab, usesClassWord, writingVocabInput } from "../src/lib/class-vocab/match";

const ROOT = path.resolve(__dirname, "..");
const failures: string[] = [];
const check = (ok: boolean, msg: string) => {
  if (!ok) failures.push(msg);
};

// ── Data ──────────────────────────────────────────────────────────────────
const allSets = [...CLASS_VOCAB_SETS, ...Object.values(CLASS_VOCAB_FALLBACK)];
check(new Set(allSets.map((s) => s.id)).size === allSets.length, "duplicate set id");
for (const set of allSets) {
  check(Boolean(CLASS_LESSONS[set.lesson]), `${set.id}: unknown lesson`);
  check(set.words.length >= 6 && set.words.length <= 8, `${set.id}: ${set.words.length} words (want 6–8)`);
  check(new Set(set.words.map((w) => w.w)).size === set.words.length, `${set.id}: repeated word`);
  for (const w of set.words) {
    check(/[\u0E00-\u0E7F]/.test(w.th), `${set.id}: "${w.w}" has no Thai meaning`);
    check(usesClassWord(`I think ${w.w} here.`, w), `${set.id}: "${w.w}" does not match itself`);
  }
}

// ── Picks a teacher would expect ──────────────────────────────────────────
const EXPECT: { task: ClassVocabTask; prompt: string; context?: string; first: string[] }[] = [
  { task: "write", prompt: "Should children under 13 be allowed to use social media?", first: ["essay-social-media"] },
  { task: "write", prompt: "Is studying abroad better than studying in your home country? How?", first: ["essay-study-abroad"] },
  { task: "write", prompt: "Should plastic bags be completely banned? Why?", first: ["essay-environment"] },
  { task: "write", prompt: "Is online learning better than traditional classroom learning? Why?", first: ["essay-tech-edu"] },
  { task: "write", prompt: "Should fast food be banned in schools? Why or why not?", first: ["essay-health"] },
  { task: "write", prompt: "Describe a person who influenced you.", first: ["essay-people", "essay-favorite"] },
  { task: "write", prompt: "Describe a time you helped someone.", first: ["essay-community", "essay-storytelling"] },
  { task: "speak", prompt: "What can individuals do on a daily basis to help protect the environment?", first: ["speak-environment"] },
  { task: "speak", prompt: "What is one challenge of working from home, and how could a person solve it?", first: ["speak-work"] },
  { task: "speak", prompt: "Do you prefer shopping online or in physical stores?", first: ["speak-shopping"] },
  { task: "speak", prompt: "Describe your hometown. What is it like, and what is special about it?", first: ["speak-places"] },
  { task: "speak", prompt: "Describe a festival or holiday you enjoy. How do you usually celebrate it?", first: ["speak-culture"] },
  { task: "speak", prompt: "Describe a close friend. What qualities do you appreciate most about them?", first: ["speak-people"] },
  { task: "write", prompt: "Should traditional exams be replaced by continuous assessment? Why?", first: ["speak-education"] },
  { task: "write", prompt: "Should governments spend money on space exploration instead of problems on Earth?", first: ["essay-tech-edu"] },
  { task: "photo", prompt: "Mother and child", first: ["photo-people"] },
  { task: "photo", prompt: "Busy city street", first: ["photo-city"] },
  { task: "photo", prompt: "Natural landscape", first: ["photo-nature"] },
];
for (const e of EXPECT) {
  const got = suggestClassVocab(e)[0]?.set.id ?? "none";
  check(e.first.includes(got), `[${e.task}] "${e.prompt}" → ${got}, wanted ${e.first.join(" or ")}`);
}

// ── "You used it" detection ───────────────────────────────────────────────
const USED: [string, string, boolean][] = [
  ["Social media has revolutionized communication.", "revolutionize", true],
  ["It posed challenges for many students.", "pose challenges", true],
  ["It gave rise to cyberbullying.", "give rise to", true],
  ["This led to many problems.", "lead to", true],
  ["He took advantage of the discount.", "take advantage of", true],
  ["We must keep that in mind.", "keep in mind", false],
  ["I immersed myself in the culture.", "immerse myself in", true],
  ["Students immerse themselves in the culture.", "immerse myself in", true],
  ["I stepped out of my comfort zone", "step out of my comfort zone", true],
  ["It’s a cost-effective choice.", "cost-effective", true],
  ["He was kindly invited.", "kind", false],
  ["She is an unkind person.", "kind", false],
  ["The contents of the box", "contentment", false],
  ["", "crucial", false],
];
for (const [answer, w, want] of USED) {
  const word = allSets.flatMap((s) => s.words).find((x) => x.w === w);
  check(Boolean(word), `test word "${w}" is not in the data`);
  if (word) check(usesClassWord(answer, word) === want, `"${answer}" vs "${w}" should be ${want}`);
}

// ── Every bundled prompt ──────────────────────────────────────────────────
type Q = { promptEn?: string; titleEn?: string; starterQuestionEn?: string; questions?: { promptEn: string }[] };
const load = (f: string) => JSON.parse(readFileSync(path.join(ROOT, "src/data", f), "utf8")) as Q[];
const essay = (t: Q) => writingVocabInput({ titleEn: t.titleEn ?? "", promptEn: t.promptEn ?? "" });
const prompts: { task: ClassVocabTask; prompt: string; context: string }[] = [
  ...load("default-writing-topics.json").map((t) => ({
    task: "write" as const,
    ...essay(t),
  })),
  ...load("default-speaking-topics.json").flatMap((t) =>
    (t.questions ?? []).map((q) => ({ task: "speak" as const, prompt: q.promptEn, context: t.titleEn ?? "" })),
  ),
  ...load("default-interactive-speaking-scenarios.json").map((s) => ({
    task: "speak" as const,
    prompt: s.starterQuestionEn ?? "",
    context: s.titleEn ?? "",
  })),
];
// A content-bank export has every live prompt; the bundled files are only samples.
const bankArg = process.argv.indexOf("--bank");
if (bankArg >= 0) {
  const bank = JSON.parse(readFileSync(process.argv[bankArg + 1]!, "utf8")) as Record<string, string>;
  const items = (k: string) => JSON.parse(bank[k] ?? "[]") as Q[];
  for (const t of items("ep-writing-topics")) prompts.push({ task: "write", ...essay(t) });
  for (const t of items("ep-speaking-topics"))
    for (const q of t.questions ?? []) prompts.push({ task: "speak", prompt: q.promptEn, context: t.titleEn ?? "" });
  for (const t of items("ep-interactive-speaking-scenarios-v1"))
    prompts.push({ task: "speak", prompt: t.starterQuestionEn ?? "", context: t.titleEn ?? "" });
}
const fallbackCount = { write: 0, speak: 0, photo: 0 };
const total = { write: 0, speak: 0, photo: 0 };
for (const p of prompts) {
  const got = suggestClassVocab(p);
  total[p.task] += 1;
  if (got[0]?.set.id.startsWith("fallback")) fallbackCount[p.task] += 1;
  if (process.argv.includes("--list")) {
    console.log(`${p.task.padEnd(5)} ${got.map((g) => g.set.id).join(" + ").padEnd(48)} ${p.context} | ${p.prompt.slice(0, 110)}`);
  }
}
console.log(`prompts: write ${total.write} (${fallbackCount.write} generic), speak ${total.speak} (${fallbackCount.speak} generic)`);

async function checkLive() {
  const env = Object.fromEntries(
    readFileSync(path.join(ROOT, ".env.local"), "utf8")
      .split("\n")
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1]!, m[2]!.replace(/^["']|["']$/g, "")]),
  );
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("--live needs Supabase settings in .env.local");
  const res = await fetch(`${url}/rest/v1/course_lessons?select=id,title,status,course_chapters(title)&limit=1000`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`course_lessons read failed: ${res.status}`);
  const rows = (await res.json()) as {
    id: string;
    title: string;
    status: string;
    course_chapters: { title: string } | null;
  }[];
  const clean = (s: string) => s.replace(/\u200b/g, "").trim();
  for (const [k, lesson] of Object.entries(CLASS_LESSONS)) {
    const row = rows.find((r) => r.id === lesson.id);
    check(Boolean(row), `lesson ${k} is not in the course`);
    if (!row) continue;
    check(row.status === "published", `lesson ${k} is ${row.status}, students cannot open it`);
    check(clean(row.title) === lesson.title, `lesson ${k} is now called "${row.title}"`);
    check(clean(row.course_chapters?.title ?? "") === lesson.chapter, `lesson ${k} chapter is "${row.course_chapters?.title}"`);
  }
  console.log(`live: ${Object.keys(CLASS_LESSONS).length} lessons checked`);
}

async function main() {
  if (process.argv.includes("--live")) await checkLive();
  if (failures.length > 0) {
    console.error(`\n${failures.length} problem(s):\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`ok: ${CLASS_VOCAB_SETS.length} topics, ${allSets.reduce((n, s) => n + s.words.length, 0)} words`);
}

void main();
