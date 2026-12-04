/**
 * Builds the Thai meaning + CEFR level for every word a Listen & Type sentence can contain.
 *
 *   npx tsx scripts/build-dictation-vocab.ts [--dry]
 *
 * Reads every dictation sentence from the database (the practice bank, the mock sets and their
 * adaptive banks, the mini diagnosis), and asks Gemini once per word — with one sentence it
 * appears in, so the meaning fits how the word is used. Output is a generated data file that only
 * the server imports; nothing is fetched while a learner practises. Words added to the bank later
 * are glossed on the fly by /api/dictation/vocab until this is re-run.
 *
 * Re-runnable: existing entries are kept, so a re-run only prices new words.
 * Only words and meanings are written — never the sentences.
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

import { tokenizeForMistakes } from "../src/lib/dictation-mistakes";
import { isVocabCefr, missedVocabWords, vocabKey } from "../src/lib/dictation-vocab";

const OUT = path.join(process.cwd(), "src/lib/dictation-vocab-data.ts");
const DRY = process.argv.includes("--dry");
const BATCH = 80;

try {
  process.loadEnvFile(path.join(process.cwd(), ".env.local"));
} catch {
  /* env already set */
}

type Entry = readonly [th: string, cefr: string];

async function loadSentences(): Promise<string[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing");
  const db = createClient(url, key, { auth: { persistSession: false } });
  const out: string[] = [];

  const { data: snap } = await db.from("content_bank_snapshots").select("payload").eq("id", "global").single();
  const raw = (snap?.payload as Record<string, unknown> | null)?.["ep-dictation-bank-v1"];
  const bank = typeof raw === "string" ? JSON.parse(raw) : raw;
  for (const round of Object.values((bank ?? {}) as Record<string, Record<string, { transcript?: string }[]>>)) {
    for (const items of Object.values(round)) for (const it of items) if (it.transcript) out.push(it.transcript);
  }

  for (const table of ["mock_fixed_set_items", "mini_diagnosis_set_items"]) {
    const { data, error } = await db.from(table).select("content,correct_answer").eq("task_type", "dictation");
    if (error) throw new Error(`${table}: ${error.message}`);
    for (const row of data ?? []) {
      const ca = row.correct_answer as { answer?: unknown } | null;
      const content = (row.content ?? {}) as {
        reference_sentence?: string;
        adaptive_dictation?: { levels?: Record<string, { sentence?: string }[]> };
      };
      const ref = typeof ca?.answer === "string" ? ca.answer : content.reference_sentence;
      if (ref) out.push(ref);
      for (const list of Object.values(content.adaptive_dictation?.levels ?? {})) {
        for (const v of list) if (v.sentence) out.push(v.sentence);
      }
    }
  }
  return out;
}

async function askGemini(items: { word: string; sentence: string }[]): Promise<Record<string, { th?: string; cefr?: string }>> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY missing — add it to .env.local");
  // Flash-Lite: its own quota bucket, so a run never eats the grading model's per-minute quota.
  const model = process.env.DICTATION_VOCAB_MODEL || "gemini-flash-lite-latest";
  const prompt = [
    "You are writing a Thai vocabulary list for Thai learners preparing for the Duolingo English Test.",
    "For each item give: th = ONE short Thai meaning of the word as it is used in the sentence (1–4 Thai words, no English,",
    "no parentheses, no romanisation, no part of speech); cefr = the word's CEFR level (A1, A2, B1, B2, C1 or C2) as in the",
    "English Vocabulary Profile. Use cefr \"X\" for names of people/places/brands and anything that is not an English word.",
    'Return JSON only: an object mapping each word (exactly as given) to {"th": "...", "cefr": "..."}.',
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
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "{}";
  return JSON.parse(text) as Record<string, { th?: string; cefr?: string }>;
}

/** Reads the generated file back — one `key: ["th", "B1"],` per line. */
function readExisting(): Record<string, Entry> {
  if (!fs.existsSync(OUT)) return {};
  const out: Record<string, Entry> = {};
  for (const m of fs.readFileSync(OUT, "utf8").matchAll(/^\s*"?([a-z]+)"?: \["([^"]*)", "([A-Z0-9]+)"\],\s*$/gm)) {
    out[m[1]!] = [m[2]!, m[3]!];
  }
  return out;
}

async function main() {
  const sentences = await loadSentences();
  const have = readExisting();

  // every word that missedVocabWords() could ever return, with the first sentence it appears in
  const firstSentence = new Map<string, string>();
  for (const s of sentences) {
    for (const tok of tokenizeForMistakes(s)) {
      const k = vocabKey(tok);
      if (!k || firstSentence.has(k)) continue;
      if (missedVocabWords(k, "?").length === 0) continue; // function word / too short
      firstSentence.set(k, s);
    }
  }
  const missing = [...firstSentence.keys()].filter((k) => !have[k]);
  console.log(`sentences: ${sentences.length} · words: ${firstSentence.size} · already done: ${firstSentence.size - missing.length} · to fetch: ${missing.length}`);
  if (DRY) {
    console.log(missing.slice(0, 80).join(", "));
    return;
  }

  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH).map((word) => ({ word, sentence: firstSentence.get(word)! }));
    let got: Record<string, { th?: string; cefr?: string }> = {};
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        got = await askGemini(batch);
        break;
      } catch (e) {
        if (attempt === 5) throw e;
        const msg = e instanceof Error ? e.message : String(e);
        const waitMs = msg.includes("429") ? 30_000 * attempt : 2_000;
        console.warn(`  batch ${i / BATCH + 1} failed (${msg.slice(0, 60)}) — retrying in ${waitMs / 1000}s`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
    for (const [w, v] of Object.entries(got)) {
      const k = vocabKey(w);
      const th = String(v?.th ?? "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/["\\]/g, "").replace(/\s+/g, " ").trim();
      const cefr = String(v?.cefr ?? "").toUpperCase().trim();
      if (!k || !firstSentence.has(k)) continue;
      if (cefr === "X" || cefr === "A1") have[k] = ["", cefr];
      else if (th && isVocabCefr(cefr)) have[k] = [th, cefr];
    }
    write(have); // keep progress — a quota error later doesn't lose the batches already paid for
    console.log(`  done ${Math.min(i + BATCH, missing.length)}/${missing.length}`);
  }

  write(have);
}

function write(have: Record<string, Entry>) {
  const body = Object.keys(have)
    .sort()
    .map((k) => `  ${k}: [${JSON.stringify(have[k]![0])}, ${JSON.stringify(have[k]![1])}],`)
    .join("\n");
  fs.writeFileSync(
    OUT,
    `/**\n * AUTO-GENERATED by scripts/build-dictation-vocab.ts — do not edit by hand.\n *\n * word → [Thai meaning, CEFR level] for every word a Listen & Type sentence can contain.\n * A1 words and names are kept with an empty meaning so they are known and never saved.\n * Server-only (large): imported by /api/dictation/vocab, never by a client component.\n */\n\nexport const DICTATION_VOCAB: Record<string, readonly [th: string, cefr: string]> = {\n${body}\n};\n`,
  );
  console.log(`wrote ${Object.keys(have).length} entries → ${path.relative(process.cwd(), OUT)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
