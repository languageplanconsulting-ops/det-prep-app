/**
 * Builds the Real Word level-test bank: up to 1,000 real words per CEFR level (A1–C2) with a Thai
 * meaning, one learner-style misspelling per word, and level-matched words that don't exist.
 *
 *   npx tsx scripts/build-realword-cefr.ts <cefrj-vocabulary-profile-1.5.csv> <octanove-vocabulary-profile-c1c2-1.0.csv> [--dry]
 *
 * Sources (see the data file header for the required credit):
 *  - CEFR-J Wordlist 1.5 (A1–B2), Tono Laboratory, TUFS — free for commercial use with citation.
 *  - Octanove Vocabulary Profile C1/C2 1.0 — CC BY-SA 4.0.
 *  Both from https://github.com/openlanguageprofiles/olp-en-cefrj
 *
 * Fakes are checked against /usr/share/dict/words (Webster's, 236k words), every CEFR headword and
 * their simple inflections, so a "fake" is never a real word. Also writes a misspelling for every
 * Listen & Type word, for the notebook's true/false review.
 *
 * Re-runnable: Thai meanings already in the output (or in the dictation list) are reused.
 */
import fs from "node:fs";
import path from "node:path";

import { DICTATION_VOCAB } from "../src/lib/dictation-vocab-data";
import { hashString, misspellingCandidates, seededRandom } from "../src/lib/realword-misspell";

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
type Level = (typeof LEVELS)[number];
const PER_LEVEL = 1000;
/** Words that don't exist, per level — 20% of fakes in the test, so fewer are needed. */
const NONWORDS_PER_LEVEL = 400;

const OUT_BANK = path.join(process.cwd(), "src/lib/realword-cefr-data.ts");
const OUT_MISSPELL = path.join(process.cwd(), "src/lib/vocab-misspellings-data.ts");
const DRY = process.argv.includes("--dry");
const [cefrjPath, octanovePath] = process.argv.slice(2).filter((a) => !a.startsWith("--"));

try {
  process.loadEnvFile(path.join(process.cwd(), ".env.local"));
} catch {
  /* env already set */
}

// ------------------------------------------------------------------ CSV + dictionary

function readCsv(file: string): Record<string, string>[] {
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head!.map((h, i) => [h, r[i] ?? ""])));
}

const SKIP_POS = new Set([
  "pronoun",
  "preposition",
  "determiner",
  "conjunction",
  "number",
  "modal auxiliary",
  "be-verb",
  "do-verb",
  "have-verb",
  "infinitive-to",
  "interjection",
]);

const dictWords = new Set(
  fs
    .readFileSync("/usr/share/dict/words", "utf8")
    .split("\n")
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean),
);

/** Real if the dictionary, a CEFR list, or a simple inflection says so. */
function makeIsReal(extra: Set<string>) {
  const has = (w: string) => dictWords.has(w) || extra.has(w);
  return (w: string): boolean => {
    if (has(w)) return true;
    const stems = [
      w.replace(/ies$/, "y"),
      w.replace(/es$/, ""),
      w.replace(/s$/, ""),
      w.replace(/ied$/, "y"),
      w.replace(/ed$/, ""),
      w.replace(/ed$/, "e"),
      w.replace(/d$/, ""),
      w.replace(/ing$/, ""),
      w.replace(/ing$/, "e"),
      w.replace(/er$/, ""),
      w.replace(/est$/, ""),
      w.replace(/ly$/, ""),
      w.replace(/ily$/, "y"),
      w.replace(/ness$/, ""),
      w.replace(/(.)\1(ed|ing|er)$/, "$1"),
    ];
    return stems.some((s) => s !== w && s.length >= 3 && has(s));
  };
}

/** Every word one deletion away — to keep "doesn't exist" fakes from being a one-letter misspelling. */
function deletions(w: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < w.length; i++) out.push(w.slice(0, i) + w.slice(i + 1));
  return out;
}

// ------------------------------------------------------------------ Thai meanings

async function askGemini(items: { word: string; pos: string }[]): Promise<Record<string, string>> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY missing — add it to .env.local");
  const model = process.env.REALWORD_VOCAB_MODEL || "gemini-flash-lite-latest";
  const prompt = [
    "You are writing a Thai vocabulary list for Thai learners preparing for the Duolingo English Test.",
    "For each English word (with its part of speech) give ONE short, common Thai meaning: 1–4 Thai words,",
    "no English, no parentheses, no romanisation, no explanation.",
    'Return JSON only: an object mapping each word (exactly as given) to its Thai meaning.',
    "",
    JSON.stringify(items),
  ].join("\n");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "{}";
  return JSON.parse(text) as Record<string, string>;
}

/** Meanings already written by a previous run: `["word", "ไทย", "pos"],` lines. */
function readExistingMeanings(): Map<string, string> {
  const out = new Map<string, string>();
  if (!fs.existsSync(OUT_BANK)) return out;
  for (const m of fs.readFileSync(OUT_BANK, "utf8").matchAll(/\["([a-z]+)", "([^"]+)", "[a-z ]*"\]/g)) {
    out.set(m[1]!, m[2]!);
  }
  return out;
}

// ------------------------------------------------------------------ main

type Real = { word: string; pos: string; level: Level };

async function main() {
  if (!cefrjPath || !octanovePath) throw new Error("usage: build-realword-cefr.ts <cefrj.csv> <octanove.csv>");
  const rows = [...readCsv(cefrjPath), ...readCsv(octanovePath)];

  // every spelling variant of every headword counts as real ("behaviour" is not a misspelling)
  const cefrWords = new Set<string>();
  for (const r of rows) for (const v of r.headword!.split("/")) cefrWords.add(v.trim().toLowerCase());
  const isReal = makeIsReal(cefrWords);
  const realDeletions = new Set<string>();
  for (const w of cefrWords) if (/^[a-z]+$/.test(w)) for (const d of deletions(w)) realDeletions.add(d);
  const nearReal = (w: string) =>
    realDeletions.has(w) || cefrWords.has(w) || deletions(w).some((d) => cefrWords.has(d) || realDeletions.has(d));

  // lowest level wins; American spelling (first variant); content words only
  const byWord = new Map<string, Real>();
  for (const r of rows) {
    const level = r.CEFR as Level;
    if (!LEVELS.includes(level) || SKIP_POS.has(r.pos ?? "")) continue;
    const first = r.headword!.split("/")[0]!.trim();
    if (!/^[a-z]+$/.test(first)) continue; // proper nouns, phrases, abbreviations
    if (first.length < (level === "A1" ? 3 : 4)) continue;
    const prev = byWord.get(first);
    if (!prev || LEVELS.indexOf(level) < LEVELS.indexOf(prev.level)) byWord.set(first, { word: first, pos: r.pos!, level });
  }

  const picked: Record<Level, Real[]> = { A1: [], A2: [], B1: [], B2: [], C1: [], C2: [] };
  for (const level of LEVELS) {
    const pool = [...byWord.values()].filter((r) => r.level === level).sort((a, b) => a.word.localeCompare(b.word));
    const rand = seededRandom(hashString(`realword-${level}`));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    if (pool.length < PER_LEVEL) console.warn(`  ${level}: only ${pool.length} eligible words`);
    picked[level] = pool.slice(0, PER_LEVEL).sort((a, b) => a.word.localeCompare(b.word));
  }

  // one misspelling per word — the most natural rule that doesn't land on a real word
  const misspell = (word: string): string | null => {
    const ok = misspellingCandidates(word).filter((c) => !isReal(c) && /^[a-z]+$/.test(c));
    if (ok.length === 0) return null;
    return ok[hashString(word) % Math.min(3, ok.length)]!;
  };

  // Words that don't exist: a letter-trigram chain trained on the level's own words, so they look and
  // sound like English at that level ("plimster", "obstrication") but are not a word, not two words
  // glued together, and not one letter away from a common word (that would be a misspelling instead).
  const commonWords = [...cefrWords].filter((w) => /^[a-z]+$/.test(w));
  const oneEditKeys = new Set<string>();
  for (const w of commonWords) for (let i = 0; i < w.length; i++) oneEditKeys.add(`${w.slice(0, i)}?${w.slice(i + 1)}`);
  const oneSubstitutionFromCommon = (w: string) => {
    for (let i = 0; i < w.length; i++) if (oneEditKeys.has(`${w.slice(0, i)}?${w.slice(i + 1)}`)) return true;
    return false;
  };
  const oneSwapFromCommon = (w: string) => {
    for (let i = 0; i < w.length - 1; i++) if (cefrWords.has(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2))) return true;
    return false;
  };
  // "carstore", "trackup", "projectack": a real word glued to something reads as a compound, not a fake
  const isCompound = (w: string) => {
    for (let i = 3; i <= w.length - 2; i++) {
      const head = w.slice(0, i);
      const tail = w.slice(i);
      if (i >= 5 && cefrWords.has(head)) return true;
      if (isReal(head) && (tail.length >= 3 ? isReal(tail) : cefrWords.has(tail))) return true;
    }
    return false;
  };
  const pronounceable = (w: string) =>
    /[aeiouy]/.test(w) &&
    !/[^aeiouy]{4}/.test(w) &&
    !/[aeiou]{3}/.test(w) &&
    !/(.)\1\1/.test(w) &&
    !/[^aeiouy]{3}$/.test(w.replace(/(nds|nts|rds|rts|rst|nks|ngs|lds|nch|tch)$/, "nt"));

  const ORDER = 3;
  const nonwords: Record<Level, string[]> = { A1: [], A2: [], B1: [], B2: [], C1: [], C2: [] };
  for (const level of LEVELS) {
    const training = [...byWord.values()].filter((r) => r.level === level).map((r) => r.word);
    const chain = new Map<string, string[]>();
    for (const w of training) {
      const s = "^".repeat(ORDER) + w + "$";
      for (let i = 0; i + ORDER < s.length; i++) {
        const k = s.slice(i, i + ORDER);
        const list = chain.get(k) ?? [];
        list.push(s[i + ORDER]!);
        chain.set(k, list);
      }
    }
    const lengths = training.map((w) => w.length).sort((a, b) => a - b);
    const minLen = Math.max(4, lengths[Math.floor(lengths.length * 0.2)]!);
    const maxLen = Math.min(13, lengths[Math.floor(lengths.length * 0.85)]!);
    const trainingSet = new Set(training);
    const rand = seededRandom(hashString(`nonword-${level}`));
    const seen = new Set<string>();
    for (let tries = 0; nonwords[level].length < NONWORDS_PER_LEVEL && tries < 400_000; tries++) {
      let ctx = "^".repeat(ORDER);
      let w = "";
      while (w.length <= maxLen) {
        const next = chain.get(ctx);
        if (!next) break;
        const c = next[Math.floor(rand() * next.length)]!;
        if (c === "$") break;
        w += c;
        ctx = ctx.slice(1) + c;
      }
      if (w.length < minLen || w.length > maxLen || seen.has(w)) continue;
      seen.add(w);
      if (trainingSet.has(w) || !pronounceable(w) || isReal(w) || nearReal(w)) continue;
      if (oneSubstitutionFromCommon(w) || oneSwapFromCommon(w) || isCompound(w)) continue;
      nonwords[level].push(w);
    }
  }

  // Thai meanings: previous run → Listen & Type list → Gemini
  const meaning = readExistingMeanings();
  for (const level of LEVELS) {
    for (const r of picked[level]) {
      if (meaning.has(r.word)) continue;
      const d = DICTATION_VOCAB[r.word];
      if (d?.[0]) meaning.set(r.word, d[0]);
    }
  }
  const missing = LEVELS.flatMap((l) => picked[l]).filter((r) => !meaning.has(r.word));

  const misspellings = LEVELS.flatMap((l) => picked[l]).map((r) => misspell(r.word));
  console.log(
    LEVELS.map((l) => `${l}: ${picked[l].length} real · ${picked[l].filter((r) => misspell(r.word)).length} misspelt · ${nonwords[l].length} non-words`).join("\n"),
  );
  console.log(`misspelling coverage ${misspellings.filter(Boolean).length}/${misspellings.length} · Thai meanings to fetch: ${missing.length}`);
  if (DRY) {
    for (const l of LEVELS) {
      const s = picked[l].slice(0, 8).map((r) => `${r.word}→${misspell(r.word)}`);
      console.log(l, s.join(" "), "|", nonwords[l].slice(0, 8).join(" "));
    }
    return;
  }

  const write = () => writeFiles(picked, nonwords, meaning, misspell);
  for (let i = 0; i < missing.length; i += 80) {
    const batch = missing.slice(i, i + 80).map((r) => ({ word: r.word, pos: r.pos }));
    let got: Record<string, string> = {};
    for (let attempt = 1; attempt <= 6; attempt++) {
      try {
        got = await askGemini(batch);
        break;
      } catch (e) {
        if (attempt === 6) throw e;
        const msg = e instanceof Error ? e.message : String(e);
        const waitMs = /429|503/.test(msg) ? 20_000 * attempt : 2_000;
        console.warn(`  batch ${i / 80 + 1} failed (${msg.slice(0, 40)}) — retrying in ${waitMs / 1000}s`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
    for (const [w, th] of Object.entries(got)) {
      const clean = String(th).replace(/\s*\([^)]*\)\s*/g, " ").replace(/["\\]/g, "").replace(/\s+/g, " ").trim();
      if (clean && /[\u0E00-\u0E7F]/.test(clean)) meaning.set(w.toLowerCase(), clean);
    }
    write();
    console.log(`  meanings ${Math.min(i + 80, missing.length)}/${missing.length}`);
  }
  write();
}

function writeFiles(
  picked: Record<Level, Real[]>,
  nonwords: Record<Level, string[]>,
  meaning: Map<string, string>,
  misspell: (w: string) => string | null,
) {
  const levelBlock = (l: Level) => {
    const reals = picked[l]
      .filter((r) => meaning.has(r.word))
      .map((r) => `      [${JSON.stringify(r.word)}, ${JSON.stringify(meaning.get(r.word))}, ${JSON.stringify(r.pos)}],`)
      .join("\n");
    const miss = picked[l]
      .filter((r) => meaning.has(r.word))
      .map((r) => [misspell(r.word), r.word] as const)
      .filter((p): p is readonly [string, string] => !!p[0])
      .map(([f, w]) => `[${JSON.stringify(f)}, ${JSON.stringify(w)}]`)
      .join(", ");
    return `  ${l}: {\n    real: [\n${reals}\n    ],\n    misspelled: [${miss}],\n    nonwords: ${JSON.stringify(nonwords[l])},\n  },`;
  };
  fs.writeFileSync(
    OUT_BANK,
    `/**
 * AUTO-GENERATED by scripts/build-realword-cefr.ts — do not edit by hand.
 *
 * Real Word level test: per CEFR level, real words [word, Thai meaning, part of speech],
 * learner-style misspellings [fake, correct word], and words that don't exist.
 *
 * Word levels:
 *  - A1–B2: The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign
 *    Studies (http://www.cefr-j.org/). Used under its terms (free for commercial use with citation).
 *  - C1–C2: Octanove Vocabulary Profile C1/C2 1.0 by Octanove Labs, licensed CC BY-SA 4.0
 *    (https://creativecommons.org/licenses/by-sa/4.0/). This level-tagged C1/C2 selection is
 *    shared under the same licence.
 *  Retrieved from https://github.com/openlanguageprofiles/olp-en-cefrj
 * Thai meanings, misspellings and non-words: English Plan.
 */

export type RealWordCefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type RealWordCefrLevelBank = {
  real: readonly (readonly [word: string, th: string, pos: string])[];
  misspelled: readonly (readonly [fake: string, correct: string])[];
  nonwords: readonly string[];
};

export const REALWORD_CEFR_BANK: Record<RealWordCefrLevel, RealWordCefrLevelBank> = {
${LEVELS.map(levelBlock).join("\n")}
};
`,
  );

  // a misspelling for every word the notebook can hold: this bank + the Listen & Type list
  const map = new Map<string, string>();
  for (const l of LEVELS) for (const r of picked[l]) {
    const f = misspell(r.word);
    if (f) map.set(r.word, f);
  }
  for (const [w, [th, cefr]] of Object.entries(DICTATION_VOCAB)) {
    if (!th || cefr === "A1" || cefr === "X" || map.has(w)) continue;
    const f = misspell(w);
    if (f) map.set(w, f);
  }
  fs.writeFileSync(
    OUT_MISSPELL,
    `/**
 * AUTO-GENERATED by scripts/build-realword-cefr.ts — do not edit by hand.
 *
 * word → one learner-style misspelling that is not itself a real word (checked against a
 * 236k-word dictionary). Used by the notebook's daily "is this spelled right?" review.
 * Server-only (large): attached to a word when it is saved, never imported by a client component.
 */

export const VOCAB_MISSPELLING: Record<string, string> = {
${[...map.keys()]
  .sort()
  .map((k) => `  ${k}: ${JSON.stringify(map.get(k))},`)
  .join("\n")}
};
`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
