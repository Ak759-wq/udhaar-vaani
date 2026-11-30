/**
 * Due-date phrases ("agle hafte tak", "15 tareekh tak", "kal tak", "10 din mein", "mahine ke ant tak")
 * and spoken phone digits. Deterministic, no AI. Dates are the shopkeeper's local calendar days.
 */
import { localDate } from "../ledger";
import { normaliseDigits } from "./numbers";

const SMALL: Record<string, number> = {
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, che: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, no: 9,
  das: 10, gyarah: 11, gyara: 11, barah: 12, bara: 12, terah: 13, tera: 13, chaudah: 14, chauda: 14, pandrah: 15, pandra: 15, solah: 16, sola: 16,
  satrah: 17, satra: 17, atharah: 18, athara: 18, unnis: 19, unees: 19, bees: 20, bis: 20, ikkis: 21, ikkees: 21, bais: 22, baees: 22, teis: 23, tees: 30,
  chaubis: 24, chaubees: 24, pachchis: 25, pachis: 25, chhabbis: 26, sattais: 27, sattaees: 27, atthais: 28, untis: 29, untees: 29, iktis: 31, ikattis: 31,
};

const NUM = `(\\d{1,2}|${Object.keys(SMALL).sort((a, b) => b.length - a.length).join("|")})`;
const toNum = (w: string) => (/^\d+$/.test(w) ? parseInt(w, 10) : SMALL[w] ?? NaN);

const WEEKDAYS: [RegExp, number][] = [
  [/(ravivaar|ravivar|itvaar|itwar|sunday|रविवार)/, 0], [/(somvaar|somvar|monday|सोमवार)/, 1], [/(mangalvaar|mangalvar|tuesday|मंगलवार)/, 2],
  [/(budhvaar|budhvar|wednesday|बुधवार)/, 3], [/(guruvaar|guruvar|brihaspativar|thursday|गुरुवार)/, 4], [/(shukravaar|shukravar|friday|शुक्रवार)/, 5],
  [/(shanivaar|shanivar|saturday|शनिवार)/, 6],
];

interface Rule { re: RegExp; at: (m: RegExpMatchArray, now: Date) => Date | null }

const add = (now: Date, days: number) => { const d = new Date(now); d.setDate(d.getDate() + days); return d; };

const RULES: Rule[] = [
  { re: /(agle|agla|next)\s+(hafte|hafta|week)(\s+(tak|me|mein))?|(ek|1)\s+hafte\s+(me|mein|tak)|hafte\s+bhar\s+(me|mein)|अगले\s+हफ्ते(\s+तक)?/, at: (_m, n) => add(n, 7) },
  { re: /(agle|agla|next)\s+(mahine|mahina|month)(\s+(tak|me|mein))?|अगले\s+महीने(\s+तक)?/, at: (_m, n) => { const d = new Date(n); d.setMonth(d.getMonth() + 1); return d; } },
  { re: /(mahine|month)\s+(ke\s+)?(ant|aakhir|akhir|end)(\s+(tak|me|mein))?|month\s+end(\s+tak)?|महीने\s+के\s+(अंत|आखिर)(\s+तक)?/, at: (_m, n) => new Date(n.getFullYear(), n.getMonth() + 1, 0) },
  { re: /(parso|parson|parsoon|परसों)\s+tak|(parso|parson)\s+tak|परसों\s+तक/, at: (_m, n) => add(n, 2) },
  { re: /\b(kal|kl|tomorrow|कल)\s+(tak|तक)\b|by\s+tomorrow/, at: (_m, n) => add(n, 1) },
  { re: new RegExp(`${NUM}\\s+(din|dino|dinon|days?)\\s+(me|mein|tak|baad|ke\\s+andar)`), at: (m, n) => { const k = toNum(m[1]); return k > 0 && k <= 120 ? add(n, k) : null; } },
  {
    re: new RegExp(`${NUM}\\s*(tarikh|tareekh|tarik|tareek|taarikh|date|तारीख)(\\s+(tak|ko|तक))?`),
    at: (m, n) => {
      const day = toNum(m[1]);
      if (!(day >= 1 && day <= 31)) return null;
      const d = new Date(n.getFullYear(), n.getMonth(), day);
      if (day <= n.getDate() || d.getMonth() !== n.getMonth()) return new Date(n.getFullYear(), n.getMonth() + 1, Math.min(day, new Date(n.getFullYear(), n.getMonth() + 2, 0).getDate()));
      return d;
    },
  },
];

function prep(text: string): string {
  return normaliseDigits(text).toLowerCase().replace(/[.,!?]/g, " ").replace(/\s+/g, " ");
}

export interface DueMatch { date: string; phrase: string }

/** Finds a due-date phrase; returns the local date (YYYY-MM-DD) and the matched phrase. */
export function findDueDate(text: string, now: Date = new Date()): DueMatch | null {
  const t = prep(text);
  for (const r of RULES) {
    const m = t.match(r.re);
    if (m) { const d = r.at(m, now); if (d) return { date: localDate(d), phrase: m[0] }; }
  }
  for (const [re, wd] of WEEKDAYS) {
    const m = t.match(new RegExp(`${re.source}\\s+(tak|तक)`));
    if (m) { let diff = (wd - now.getDay() + 7) % 7; if (diff === 0) diff = 7; return { date: localDate(add(now, diff)), phrase: m[0] }; }
  }
  return null;
}

export function parseDueDate(text: string, now: Date = new Date()): string | null {
  return findDueDate(text, now)?.date ?? null;
}

/** Removes the due-date phrase so "500 udhaar, 15 tareekh tak" is not read as two amounts. */
export function stripDueDate(text: string, now: Date = new Date()): string {
  const m = findDueDate(text, now);
  if (!m) return text;
  return prep(text).replace(m.phrase, " ").replace(/\s+/g, " ").trim();
}

/** "15 Dec" style label for a YYYY-MM-DD date. */
export function dueLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

const DIGIT_WORDS: Record<string, string> = {
  shunya: "0", shoonya: "0", zero: "0", sifar: "0", ek: "1", one: "1", do: "2", two: "2", teen: "3", tin: "3", three: "3", char: "4", chaar: "4", four: "4",
  paanch: "5", panch: "5", five: "5", chhe: "6", chhah: "6", che: "6", six: "6", saat: "7", sat: "7", seven: "7", aath: "8", ath: "8", eight: "8",
  nau: "9", nine: "9", "शून्य": "0", "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पांच": "5", "पाँच": "5", "छह": "6", "छः": "6", "सात": "7", "आठ": "8", "नौ": "9",
};

/** Phone number from typed or spoken digits ("98765 43210", "nau aath saat ..."). Returns 10 digits or null. */
export function parsePhone(text: string): string | null {
  const t = normaliseDigits(text).toLowerCase();
  let digits = "";
  for (const tok of t.split(/[\s,.-]+/)) {
    if (/^\+?\d+$/.test(tok)) digits += tok.replace("+", "");
    else if (tok === "double" || tok === "dabal") digits += "D";
    else if (DIGIT_WORDS[tok] !== undefined) digits += DIGIT_WORDS[tok];
  }
  digits = digits.replace(/D(\d)/g, "$1$1").replace(/D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
