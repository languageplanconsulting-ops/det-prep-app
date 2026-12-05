/**
 * Learner-style misspellings ("recieve", "accomodate", "seperate") for the Real Word
 * level test and the notebook's true/false review. Pure and deterministic: the same
 * word and seed always give the same candidates. Callers must still check a candidate
 * is not itself a real word — the build script does that against a dictionary.
 */

const VOWELS = "aeiou";

function isVowel(c: string | undefined): boolean {
  return !!c && VOWELS.includes(c);
}

/** Every rule's output for `word`, most natural-looking first. May include duplicates or real words. */
export function misspellingCandidates(word: string): string[] {
  const w = word.toLowerCase();
  const out: string[] = [];
  const push = (s: string) => {
    if (s !== w && s.length >= 3) out.push(s);
  };

  // ie ↔ ei (receive → recieve, believe → beleive)
  if (w.includes("ie")) push(w.replace("ie", "ei"));
  if (w.includes("ei")) push(w.replace("ei", "ie"));

  // suffix confusions learners actually make
  const suffixSwaps: [RegExp, string][] = [
    [/able$/, "ible"],
    [/ible$/, "able"],
    [/ance$/, "ence"],
    [/ence$/, "ance"],
    [/ant$/, "ent"],
    [/ent$/, "ant"],
    [/ary$/, "ery"],
    [/ery$/, "ary"],
    [/tion$/, "sion"],
    [/sion$/, "tion"],
    [/ful$/, "full"],
    [/ly$/, "ley"],
    [/ous$/, "us"],
  ];
  for (const [re, rep] of suffixSwaps) if (re.test(w)) push(w.replace(re, rep));

  // double → single consonant (accommodate → accomodate) and single → double (begin → beggin)
  for (let i = 1; i < w.length; i++) {
    if (w[i] === w[i - 1] && !isVowel(w[i])) push(w.slice(0, i) + w.slice(i + 1));
  }
  for (let i = 1; i < w.length - 1; i++) {
    const c = w[i]!;
    if (!isVowel(c) && c !== w[i - 1] && c !== w[i + 1] && isVowel(w[i - 1]) && isVowel(w[i + 1]) && "lmnprst".includes(c)) {
      push(w.slice(0, i) + c + w.slice(i));
    }
  }

  // unstressed-vowel swap in the middle (separate → seperate, definite → definate)
  const vowelSwap: Record<string, string> = { a: "e", e: "i", i: "e", o: "u", u: "o" };
  for (let i = 1; i < w.length - 1; i++) {
    const c = w[i]!;
    if (isVowel(c) && !isVowel(w[i - 1]) && !isVowel(w[i + 1])) push(w.slice(0, i) + vowelSwap[c]! + w.slice(i + 1));
  }

  // sound-spelling confusions (phone → fone, city → sity, knife → nife, write → rite)
  const sounds: [RegExp, string][] = [
    [/ph/, "f"],
    [/^kn/, "n"],
    [/^wr/, "r"],
    [/ck/, "k"],
    [/ce/, "se"],
    [/ci/, "si"],
    [/^c(?=[aou])/, "k"],
    [/gh(?=t)/, ""],
    [/mb$/, "m"],
    [/x/, "ks"],
    [/qu/, "kw"],
    [/y$/, "ey"],
  ];
  for (const [re, rep] of sounds) if (re.test(w)) push(w.replace(re, rep));

  // silent final e dropped / added (strange → strang, plan → plane is real so the checker drops it)
  if (w.endsWith("e") && !isVowel(w[w.length - 2])) push(w.slice(0, -1));

  // two neighbouring vowels swapped (because → becuase, again → agian) and -le → -el (simple → simpel).
  // Consonant swaps ("ahcieve") look like typos, not spelling mistakes, so they're left out.
  for (let i = 1; i < w.length - 1; i++) {
    const a = w[i]!;
    const b = w[i + 1]!;
    if (a !== b && isVowel(a) && isVowel(b) && !isVowel(w[i + 2])) push(w.slice(0, i) + b + a + w.slice(i + 2));
  }
  if (/[^aeiou]le$/.test(w) && w.length >= 5) push(w.slice(0, -2) + "el");

  return [...new Set(out)];
}

/** Small seeded RNG (mulberry32) so builds are reproducible. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
