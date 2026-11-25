/**
 * Dictation mistake detector — labels WHY a typed sentence differs from the
 * reference (missing -ed, missing -s, comma, spelling, …), so the report can
 * say more than "red = wrong" and we can spot a learner's recurring habits.
 *
 * Feedback only: scoring stays in dictation-diff.ts and is not affected.
 * Pure + dependency-free; mobile/lib/dictation-mistakes.ts is a copy — keep
 * the two in sync.
 *
 * Calibrated on 439 real mock + mini-diagnosis answers (Nov 2026): the
 * rule-based categories (-ed, -s, comma, articles, spelling) are precise; the
 * "sounds like" / "other word" buckets are best-effort when an answer is
 * badly garbled.
 */

export type DictationMistakeCategory =
  | "missing_ed"
  | "missing_s"
  | "word_form"
  | "missing_comma"
  | "extra_comma"
  | "spelling"
  | "article"
  | "small_word"
  | "sounds_like"
  | "linker"
  | "chunk"
  | "spacing"
  | "missing_word"
  | "wrong_word"
  | "extra_word";

export type DictationMistake = {
  category: DictationMistakeCategory;
  /** What the sentence had ("" when the learner added something). */
  expected: string;
  /** What the learner typed ("" when they left it out). */
  typed: string;
};

export type DictationMistakeInfo = {
  labelTh: string;
  labelEn: string;
  tipTh: string;
  tipEn: string;
  /**
   * Habit-worthy: a pattern a learner can fix with a rule. "Other word" and
   * "missed a word" are real but not a habit you can coach in one line.
   */
  habit: boolean;
};

export const DICTATION_MISTAKE_INFO: Record<DictationMistakeCategory, DictationMistakeInfo> = {
  missing_ed: {
    labelTh: "ลืม -ed ท้ายกริยา",
    labelEn: "Missing -ed",
    tipTh:
      "ถ้าประโยคเล่าเรื่องที่เกิดขึ้นแล้ว กริยามักลงท้าย -ed — ตั้งใจฟังเสียง /t/ /d/ /ɪd/ ท้ายคำ (managed, looked, decided) แล้วเช็กกริยาทุกตัวก่อนส่ง",
    tipEn: "Past events usually need -ed — listen for the /t/ /d/ /ɪd/ at the end of verbs and check every verb before submitting.",
    habit: true,
  },
  missing_s: {
    labelTh: "ลืม -s / -es",
    labelEn: "Missing -s / -es",
    tipTh:
      "เช็ก 2 จุด: คำนามที่มีมากกว่า 1 (two chickens, on Saturdays) และกริยาหลัง he / she / it (she reads) — เสียง /s/ /z/ ท้ายคำเบามาก ต้องตั้งใจฟัง",
    tipEn: "Check plural nouns (two chickens) and verbs after he / she / it (she reads) — the final /s/ /z/ is very soft.",
    habit: true,
  },
  word_form: {
    labelTh: "รูปคำไม่ตรง",
    labelEn: "Wrong word form",
    tipTh:
      "ได้ยินคำถูกแล้ว แต่ท้ายคำไม่ตรง (-ing / -ed / -s / -al) — ดูว่าคำนั้นทำหน้าที่อะไรในประโยค แล้วเลือกรูปให้เข้ากับไวยากรณ์",
    tipEn: "You heard the word but the ending is off (-ing / -ed / -s / -al) — pick the form the grammar of the sentence needs.",
    habit: true,
  },
  missing_comma: {
    labelTh: "ลืม comma",
    labelEn: "Missing comma",
    tipTh:
      "comma มักอยู่ก่อน but / and / so ที่เชื่อม 2 ประโยค, หลังส่วนขึ้นต้น (Although…, After…,) และรอบส่วนขยาย (, which…,) — ผู้พูดจะหยุดสั้น ๆ ตรงนั้น",
    tipEn: "Commas usually go before but / and / so joining two clauses, after an opening phrase (Although…,) and around extra info (, which…,) — the speaker pauses there.",
    habit: true,
  },
  extra_comma: {
    labelTh: "ใส่ comma เกิน",
    labelEn: "Extra comma",
    tipTh: "ใส่ comma เฉพาะตรงที่ผู้พูดหยุดจริง ๆ และเป็นจุดแบ่งประโยค — ไม่ต้องใส่ระหว่างประธานกับกริยา",
    tipEn: "Only add a comma where the speaker really pauses at a clause break — never between subject and verb.",
    habit: true,
  },
  spelling: {
    labelTh: "สะกดผิด",
    labelEn: "Spelling",
    tipTh:
      "ได้ยินถูกแต่สะกดพลาด — จดคำที่ผิดลงสมุดโน้ต แล้วทบทวนตัวสะกดบ่อย ๆ โดยเฉพาะตัวอักษรซ้อน (rr, ll, ss) และสระเงียบ",
    tipEn: "You heard it right but spelled it wrong — note these words and review double letters and silent vowels.",
    habit: true,
  },
  article: {
    labelTh: "ตก / สลับ a, an, the",
    labelEn: "Articles (a / an / the)",
    tipTh: "a / an / the พูดเร็วและเบามาก มักติดไปกับคำถัดไป — ก่อนคำนามทุกตัว ถามตัวเองว่ามีคำนำหน้าไหม",
    tipEn: "a / an / the are fast and quiet and blend into the next word — ask yourself if each noun has one.",
    habit: true,
  },
  small_word: {
    labelTh: "ตกคำเล็ก (to, of, at, is…)",
    labelEn: "Small words (to, of, at, is…)",
    tipTh: "คำเล็กอย่าง to / of / at / is ถูกออกเสียงเบาและรวบ — ฟังจบแล้วอ่านทวนประโยคที่พิมพ์ ว่าไวยากรณ์ครบไหม",
    tipEn: "Small words (to / of / at / is) are reduced in speech — re-read your sentence to check the grammar is complete.",
    habit: true,
  },
  sounds_like: {
    labelTh: "ได้ยินเป็นคำที่เสียงคล้าย",
    labelEn: "Misheard (sounds similar)",
    tipTh:
      "เสียงใกล้กันจนจับผิดคำ (council → cancel) — ใช้ความหมายของทั้งประโยคช่วยเดา ถ้าคำที่ได้ยินไม่เข้ากับเรื่อง ให้ฟังซ้ำจุดนั้น",
    tipEn: "A similar sound tricked you (council → cancel) — use the meaning of the whole sentence; if a word doesn’t fit, replay that part.",
    habit: true,
  },
  linker: {
    labelTh: "คำเชื่อมผิด (but / and / so)",
    labelEn: "Wrong linking word",
    tipTh: "คำเชื่อมกำหนดความหมายทั้งประโยค — ฟังว่าเป็นการขัดแย้ง (but), เพิ่มเติม (and) หรือผลลัพธ์ (so)",
    tipEn: "Linking words set the meaning — contrast (but), addition (and) or result (so).",
    habit: true,
  },
  chunk: {
    labelTh: "จำประโยคไม่ครบ (ตกทั้งท่อน)",
    labelEn: "Lost part of the sentence",
    tipTh:
      "ประโยคยาวจนจำไม่ทัน — รอบแรกจดแค่คำหลัก (นาม / กริยา) แบบย่อ แล้วใช้รอบที่ 2–3 เติมคำเล็กและท้ายคำ",
    tipEn: "The sentence was too long to hold — on the first listen jot down key words only, then fill in small words on replays.",
    habit: true,
  },
  spacing: {
    labelTh: "เว้นวรรคผิด",
    labelEn: "Spacing (joined / split word)",
    tipTh: "ระวังคำที่เขียนติดกันหรือแยกกัน (everyone / every one, long-term)",
    tipEn: "Watch words written together or apart (everyone / every one, long-term).",
    habit: true,
  },
  missing_word: {
    labelTh: "ตกคำ",
    labelEn: "Missed a word",
    tipTh: "อ่านทวนสิ่งที่พิมพ์เทียบกับความหมาย ถ้าประโยคดูขาด ๆ ให้ฟังซ้ำ",
    tipEn: "Re-read what you typed against the meaning; if something feels missing, replay.",
    habit: false,
  },
  wrong_word: {
    labelTh: "ได้ยินเป็นคำอื่น",
    labelEn: "Different word",
    tipTh: "พิมพ์เป็นคำอื่นไปเลย — ฟังซ้ำตรงจุดนั้น และอย่าเดาจากความจำ",
    tipEn: "You typed a different word — replay that spot instead of guessing from memory.",
    habit: false,
  },
  extra_word: {
    labelTh: "พิมพ์คำเกิน",
    labelEn: "Extra word",
    tipTh: "พิมพ์เฉพาะสิ่งที่ได้ยิน อย่าเติมคำเพื่อให้ประโยคดูสมบูรณ์",
    tipEn: "Type only what you hear — don’t add words to make the sentence feel complete.",
    habit: false,
  },
};

// ---------------------------------------------------------------- tokenising

/** Same policy as the report's word diff: case and apostrophes ignored, the comma is its own token. */
export function tokenizeForMistakes(s: string): string[] {
  return String(s ?? "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[.!?;:"()–—]/g, " ")
    .replace(/(\w)-(\w)/g, "$1$2") // long-term ≈ longterm
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => w.split(/(,)/).filter(Boolean))
    .map((w) => (w === "," ? w : w.replace(/[^a-z0-9,]/g, "")))
    .filter(Boolean);
}

function lev(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n]!;
}

type Op =
  | { op: "ok"; e: string }
  | { op: "sub"; e: string; u: string }
  | { op: "del"; e: string }
  | { op: "ins"; u: string };

/** Token alignment where a near-miss substitution is cheaper than delete+insert. */
function align(E: string[], U: string[]): Op[] {
  const m = E.length;
  const n = U.length;
  const subCost = (e: string, u: string) => {
    if (e === u) return 0;
    if (e === "," || u === ",") return 9;
    return 1.6 * (lev(e, u) / Math.max(e.length, u.length));
  };
  const D: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 1; i <= m; i++) D[i]![0] = i;
  for (let j = 1; j <= n; j++) D[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      D[i]![j] = Math.min(
        D[i - 1]![j]! + 1,
        D[i]![j - 1]! + 1,
        D[i - 1]![j - 1]! + subCost(E[i - 1]!, U[j - 1]!),
      );
    }
  }
  const ops: Op[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i]![j] === D[i - 1]![j - 1]! + subCost(E[i - 1]!, U[j - 1]!)) {
      ops.push(E[i - 1] === U[j - 1] ? { op: "ok", e: E[i - 1]! } : { op: "sub", e: E[i - 1]!, u: U[j - 1]! });
      i--;
      j--;
    } else if (i > 0 && D[i]![j] === D[i - 1]![j]! + 1) {
      ops.push({ op: "del", e: E[i - 1]! });
      i--;
    } else {
      ops.push({ op: "ins", u: U[j - 1]! });
      j--;
    }
  }
  return ops.reverse();
}

// ---------------------------------------------------------------- word rules

const ARTICLES = new Set(["a", "an", "the"]);
const SMALL_WORDS = new Set([
  "to", "of", "in", "on", "at", "for", "with", "by", "from", "and", "but", "or", "so", "is", "are", "was",
  "were", "be", "been", "has", "have", "had", "will", "would", "can", "could", "should", "that", "it", "as",
  "if", "than", "then", "do", "does", "did", "not", "up", "out", "into", "about",
]);
const LINKERS = new Set([
  "and", "but", "so", "or", "because", "although", "though", "while", "when", "then", "yet", "since", "as",
  "if", "unless", "whereas",
]);
const HOMOPHONES: string[][] = [
  ["their", "there", "theyre"], ["to", "too", "two"], ["then", "than"], ["your", "youre"], ["its", "it"],
  ["were", "where", "wear"], ["hear", "here"], ["know", "no", "now"], ["buy", "by", "bye"],
  ["whether", "weather"], ["accept", "except"], ["affect", "effect"], ["quite", "quiet"], ["lose", "loose"],
  ["passed", "past"], ["whole", "hole"], ["right", "write"], ["week", "weak"], ["peace", "piece"],
  ["through", "threw"], ["new", "knew"], ["our", "are", "hour"], ["for", "four"], ["one", "won"],
  ["which", "witch"], ["break", "brake"], ["sea", "see"], ["meet", "meat"], ["of", "off"],
  ["this", "these"], ["that", "those"], ["fair", "fare"], ["tail", "tale"], ["plain", "plane"],
];
const isHomophone = (a: string, b: string) => HOMOPHONES.some((g) => g.includes(a) && g.includes(b));

function soundex(w: string): string {
  const map: Record<string, number> = {
    b: 1, f: 1, p: 1, v: 1, c: 2, g: 2, j: 2, k: 2, q: 2, s: 2, x: 2, z: 2, d: 3, t: 3, l: 4, m: 5, n: 5, r: 6,
  };
  let out = w[0] ?? "";
  let prev = map[w[0] ?? ""] ?? 0;
  for (const ch of w.slice(1)) {
    const c = map[ch] ?? 0;
    if (c && c !== prev) out += String(c);
    if (!"hw".includes(ch)) prev = c;
  }
  return out.slice(0, 5);
}

function sForms(base: string): string[] {
  return [base + "s", base + "es", base.replace(/y$/, "ies")];
}
function edForms(base: string): string[] {
  return [base + "ed", base + "d", base.replace(/y$/, "ied"), base + base.slice(-1) + "ed"];
}

const SUFFIX = /(ing|ed|es|s|ly|er|est|al|d)$/;

function endingCategory(exp: string, typ: string): DictationMistakeCategory | null {
  if (sForms(typ).includes(exp)) return "missing_s";
  if (edForms(typ).includes(exp)) return "missing_ed";
  if (sForms(exp).includes(typ) || edForms(exp).includes(typ)) return "word_form";
  // Same stem, different ending: climbed → climbing, environmental → environment.
  const sufE = (exp.match(SUFFIX) ?? [""])[0];
  const sufT = (typ.match(SUFFIX) ?? [""])[0];
  const stemE = exp.replace(SUFFIX, "");
  const stemT = typ.replace(SUFFIX, "");
  if (sufE !== sufT && stemE.length >= 3 && lev(stemE, stemT) <= 1) return "word_form";
  return null;
}

// ---------------------------------------------------------------- classifier

/** Every mistake in one typed answer, in sentence order. Empty when the answer matches. */
export function classifyDictationMistakes(expected: string, typed: string): DictationMistake[] {
  const E = tokenizeForMistakes(expected);
  const U = tokenizeForMistakes(typed);
  if (E.length === 0) return [];
  const ops = align(E, U);
  const out: DictationMistake[] = [];

  // A run of 3+ skipped words is one "lost the chunk" mistake (memory), not 3
  // separate missed words. That includes giving up before the end.
  for (let k = 0; k < ops.length; ) {
    if (ops[k]!.op !== "del") {
      k++;
      continue;
    }
    let r = k;
    while (r < ops.length && ops[r]!.op === "del") r++;
    const words = ops.slice(k, r).filter((o) => o.op === "del" && o.e !== ",") as Array<{ op: "del"; e: string }>;
    if (words.length >= 3) {
      out.push({ category: "chunk", expected: words.map((o) => o.e).join(" "), typed: "" });
      for (let q = k; q < r; q++) ops[q] = { op: "ok", e: "" };
    }
    k = r;
  }

  // Neighbouring words, so a comma mistake reads "chickens, even" — not a lone ",".
  const wordAt = (k: number, dir: -1 | 1): string => {
    for (let q = k + dir; q >= 0 && q < ops.length; q += dir) {
      const o = ops[q]!;
      const w = o.op === "ins" ? o.u : o.e;
      if (w && w !== ",") return w;
    }
    return "";
  };
  const around = (k: number, withComma: boolean) => {
    const before = wordAt(k, -1);
    const after = wordAt(k, 1);
    return `${before}${withComma ? "," : ""} ${after}`.trim();
  };

  for (let k = 0; k < ops.length; k++) {
    const o = ops[k]!;
    if (o.op === "ok") continue;
    const next = ops[k + 1];

    if (o.op === "del") {
      // "every one" typed as "everyone" can also align as del + sub
      if (next?.op === "sub" && next.u === o.e + next.e) {
        out.push({ category: "spacing", expected: `${o.e} ${next.e}`, typed: next.u });
        k++;
        continue;
      }
      if (o.e === ",") out.push({ category: "missing_comma", expected: around(k, true), typed: around(k, false) });
      else if (ARTICLES.has(o.e)) out.push({ category: "article", expected: o.e, typed: "" });
      else if (SMALL_WORDS.has(o.e)) out.push({ category: "small_word", expected: o.e, typed: "" });
      else out.push({ category: "missing_word", expected: o.e, typed: "" });
      continue;
    }
    if (o.op === "ins") {
      // "long-term" typed as "long term" can also align as ins + sub
      if (next?.op === "sub" && next.e === o.u + next.u) {
        out.push({ category: "spacing", expected: next.e, typed: `${o.u} ${next.u}` });
        k++;
        continue;
      }
      if (o.u === ",") out.push({ category: "extra_comma", expected: around(k, false), typed: around(k, true) });
      else out.push({ category: "extra_word", expected: "", typed: o.u });
      continue;
    }

    // substitution
    // "every one" ↔ "everyone": a word plus its neighbour equals the other side
    if (next?.op === "ins" && o.e === o.u + next.u) {
      out.push({ category: "spacing", expected: o.e, typed: `${o.u} ${next.u}` });
      k++;
      continue;
    }
    if (next?.op === "del" && o.u === o.e + next.e) {
      out.push({ category: "spacing", expected: `${o.e} ${next.e}`, typed: o.u });
      k++;
      continue;
    }
    if (ARTICLES.has(o.e) && ARTICLES.has(o.u)) {
      out.push({ category: "article", expected: o.e, typed: o.u });
      continue;
    }
    const ending = endingCategory(o.e, o.u);
    if (ending) {
      out.push({ category: ending, expected: o.e, typed: o.u });
      continue;
    }
    if (LINKERS.has(o.e) && LINKERS.has(o.u)) {
      out.push({ category: "linker", expected: o.e, typed: o.u });
      continue;
    }
    if (isHomophone(o.e, o.u)) {
      out.push({ category: "sounds_like", expected: o.e, typed: o.u });
      continue;
    }
    const d = lev(o.e, o.u);
    const longest = Math.max(o.e.length, o.u.length);
    // Short words need a tighter bar: halt → hold is a mishearing, not a typo.
    if (d <= 1 || (d === 2 && longest >= 5) || d / longest <= 0.34) {
      out.push({ category: "spelling", expected: o.e, typed: o.u });
      continue;
    }
    if (lev(soundex(o.e), soundex(o.u)) <= 1) {
      out.push({ category: "sounds_like", expected: o.e, typed: o.u });
      continue;
    }
    out.push({ category: "wrong_word", expected: o.e, typed: o.u });
  }
  return out;
}

export type DictationMistakeGroup = {
  category: DictationMistakeCategory;
  info: DictationMistakeInfo;
  items: DictationMistake[];
};

/** One answer's mistakes grouped by category — habit categories first, biggest first. */
export function groupDictationMistakes(mistakes: DictationMistake[]): DictationMistakeGroup[] {
  const by = new Map<DictationMistakeCategory, DictationMistake[]>();
  for (const m of mistakes) by.set(m.category, [...(by.get(m.category) ?? []), m]);
  return [...by.entries()]
    .map(([category, items]) => ({ category, info: DICTATION_MISTAKE_INFO[category], items }))
    .sort((a, b) => Number(b.info.habit) - Number(a.info.habit) || b.items.length - a.items.length);
}

export type DictationAnswerSample = { expected: string; typed: string; at?: string | null };

export type DictationHabit = {
  category: DictationMistakeCategory;
  labelTh: string;
  labelEn: string;
  tipTh: string;
  tipEn: string;
  /** How many of the analysed answers had this mistake at least once. */
  answers: number;
  /** Up to 3 real examples from the learner's own answers. */
  examples: Array<{ expected: string; typed: string }>;
};

/**
 * A learner's recurring habits across recent answers: habit categories that
 * showed up in at least `minAnswers` answers, ranked by how many answers they hit.
 */
export function findDictationHabits(
  samples: DictationAnswerSample[],
  opts: { top?: number; minAnswers?: number } = {},
): { answersAnalysed: number; habits: DictationHabit[] } {
  const top = opts.top ?? 3;
  const minAnswers = opts.minAnswers ?? 2;
  const tally = new Map<DictationMistakeCategory, DictationHabit>();
  let answersAnalysed = 0;
  for (const s of samples) {
    if (!s.expected?.trim() || !s.typed?.trim()) continue;
    answersAnalysed++;
    const seen = new Set<DictationMistakeCategory>();
    for (const m of classifyDictationMistakes(s.expected, s.typed)) {
      const info = DICTATION_MISTAKE_INFO[m.category];
      if (!info.habit) continue;
      const h =
        tally.get(m.category) ??
        ({
          category: m.category,
          labelTh: info.labelTh,
          labelEn: info.labelEn,
          tipTh: info.tipTh,
          tipEn: info.tipEn,
          answers: 0,
          examples: [],
        } satisfies DictationHabit);
      if (!seen.has(m.category)) {
        h.answers++;
        seen.add(m.category);
      }
      if (h.examples.length < 3 && !h.examples.some((x) => x.expected === m.expected && x.typed === m.typed)) {
        h.examples.push({ expected: m.expected, typed: m.typed });
      }
      tally.set(m.category, h);
    }
  }
  const habits = [...tally.values()]
    .filter((h) => h.answers >= minAnswers)
    .sort((a, b) => b.answers - a.answers)
    .slice(0, top);
  return { answersAnalysed, habits };
}
