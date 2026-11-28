/** Fuzzy customer-name matching tolerant to Hinglish spellings, honorifics and Devanagari. */

export const HONORIFICS = [
  "ji", "jee", "aunty", "auntie", "anna", "kaka", "kaki", "bhai", "bhaiya", "bhaiyya", "didi", "sahab", "saheb", "chacha", "chachi",
  "tai", "uncle", "amma", "akka", "mama", "mausi", "dada", "babu", "seth", "bhau", "madam", "sir",
];

const STOP = new Set([
  "maine", "mene", "main", "mera", "meri", "unka", "unki", "uska", "uski", "aap", "aapka", "sab", "kitna", "kitne", "kya", "ab", "aaj",
  "kal", "yeh", "ye", "woh", "wo", "isko", "usko", "unko", "inka", "hamara", "please", "bhaiya", "the", "is", "of", "to", "inke", "unke",
  "khata", "khate", "udhaar", "udhar", "hisaab", "hisab", "naam", "paise", "rupaye", "sau", "hazaar", "baaki", "baki",
]);

const DEVA: Record<string, string> = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri",
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "ळ": "l", "़": "", "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri",
  "ं": "n", "ँ": "n", "ः": "h", "्": "",
};
const CONSONANTS = new Set("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ".split(""));
const MATRAS = new Set("ािीुूेैोौृ्ंँः़".split(""));

export function transliterate(s: string): string {
  let out = "";
  const chars = [...s];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (DEVA[ch] === undefined) { out += ch; continue; }
    out += DEVA[ch];
    // inherent 'a' after consonant if next isn't a matra/virama and not end of word
    if (CONSONANTS.has(ch)) {
      const next = chars[i + 1];
      if (next && !MATRAS.has(next) && /[\u0900-\u097F]/.test(next)) out += "a";
    }
  }
  return out;
}

export function normName(s: string): string {
  return transliterate(s)
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/(.)\1+/g, "$1")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Sharma ji" -> "sharma" ; "Gupta aunty" -> "gupta" */
export function baseName(s: string): string {
  const hon = HONORIFICS.map(normName);
  const parts = normName(s)
    .split(" ")
    .filter((p) => p && !hon.includes(p))
    .map((p) => (p.length > 4 && p.endsWith("ji") ? p.slice(0, -2) : p));
  return parts.join(" ");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export function similarity(a: string, b: string): number {
  const x = baseName(a), y = baseName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const d = levenshtein(x, y);
  return 1 - d / Math.max(x.length, y.length);
}

export interface NameMatch<T> { item: T; score: number }

export function bestMatches<T extends { name: string }>(query: string, items: T[]): NameMatch<T>[] {
  return items
    .map((item) => ({ item, score: similarity(query, item.name) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Look for any known customer mentioned anywhere in free text (token n-grams). */
export function findCustomerInText<T extends { name: string }>(text: string, items: T[]): NameMatch<T> | null {
  const tokens = normName(text).split(" ").filter((t) => t && !STOP.has(t));
  let best: NameMatch<T> | null = null;
  for (const item of items) {
    const target = baseName(item.name);
    const n = target.split(" ").length;
    for (let i = 0; i + n <= tokens.length; i++) {
      const gram = tokens.slice(i, i + n).join(" ");
      const d = levenshtein(gram, target);
      const score = 1 - d / Math.max(gram.length, target.length);
      if (!best || score > best.score) best = { item, score };
    }
  }
  return best && best.score >= 0.6 ? best : null;
}

/** Extract a probable new customer name like "Verma ji" from "Verma ji ka 500 likho". */
export function guessNameFromText(text: string): string | null {
  const t = transliterate(text);
  const hon = HONORIFICS.join("|");
  const m = t.match(new RegExp(`([A-Za-z]+)\\s+(${hon})\\b`, "i"));
  if (m && !STOP.has(m[1].toLowerCase())) return cap(m[1]) + " " + m[2].toLowerCase();
  const m2 = t.match(/([A-Za-z]{3,})\s+(?:ka|ki|ke|ko|ne)\b/i);
  if (m2 && !STOP.has(m2[1].toLowerCase())) return cap(m2[1]);
  return null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
