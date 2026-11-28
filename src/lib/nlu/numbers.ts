/**
 * Deterministic Indian number-expression parser (Hinglish / Hindi / Marathi / Tamil basics).
 * Used to validate amounts the AI extracts. Returns amounts in integer paise.
 *
 *   "do hazaar chaar sau" -> 240000   "dedh sau" -> 15000   "saade teen sau" -> 35000
 *   "800 ya 1800"         -> ambiguous [80000, 180000]
 */

const HINDI_1_99 = [
  "", "ek", "do", "teen", "char", "paanch", "chhah", "saat", "aath", "nau", "das",
  "gyarah", "barah", "terah", "chaudah", "pandrah", "solah", "satrah", "atharah", "unnis", "bees",
  "ikkis", "baais", "teis", "chaubis", "pachchis", "chhabbis", "sattais", "atthais", "untis", "tees",
  "ikattis", "battis", "taintis", "chautis", "paintis", "chhattis", "saintis", "adtis", "untalis", "chalis",
  "iktalis", "bayalis", "taintalis", "chavalis", "paintalis", "chhiyalis", "saintalis", "adtalis", "unchas", "pachaas",
  "ikyavan", "baavan", "tirpan", "chauvan", "pachpan", "chhappan", "sattavan", "atthavan", "unsath", "saath",
  "iksath", "baasath", "tirsath", "chaunsath", "painsath", "chhiyasath", "sadsath", "adsath", "unhattar", "sattar",
  "ikhattar", "bahattar", "tihattar", "chauhattar", "pachhattar", "chhihattar", "satattar", "athattar", "unasi", "assi",
  "ikyasi", "bayasi", "tirasi", "chaurasi", "pachasi", "chhiyasi", "sattasi", "athasi", "nawasi", "nabbe",
  "ikyanve", "banve", "tiranve", "chauranve", "pachanve", "chhiyanve", "sattanve", "atthanve", "ninyanve",
];

const EXTRA_UNITS: Record<string, number> = {
  // Hindi variants
  chaar: 4, panch: 5, chhe: 6, chah: 6, che: 6, chheh: 6, sat: 7, ath: 8, dus: 10, gyara: 11, bara: 12,
  pandra: 15, satra: 17, athara: 18, unnees: 19, pachis: 25, pachees: 25, pachas: 50, pachaas: 50, chaalis: 40,
  ikkees: 21, baees: 22, chaubees: 24, tis: 30, sattar: 70, nabbe: 90, nabe: 90,
  // Marathi basics
  don: 2, tin: 3, pach: 5, saha: 6, daha: 10, vees: 20, tees: 30, chalees: 40, pannas: 50, sath: 60,
  // Tamil basics (romanised)
  onnu: 1, ondru: 1, oru: 1, rendu: 2, irandu: 2, moonu: 3, moondru: 3, naalu: 4, nangu: 4, anju: 5, ainthu: 5,
  aaru: 6, ezhu: 7, elu: 7, ettu: 8, onbadhu: 9, ombodhu: 9, pathu: 10, irupathu: 20, muppathu: 30, aimbathu: 50,
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

const MULTIPLIERS: Record<string, number> = {
  sau: 100, so: 100, saw: 100, sou: 100, hundred: 100, shambhar: 100, nooru: 100, nuru: 100,
  hazaar: 1000, hazar: 1000, hajar: 1000, hajaar: 1000, hazzar: 1000, thousand: 1000, aayiram: 1000, ayiram: 1000, k: 1000,
  lakh: 100000, lac: 100000, lakhs: 100000, laakh: 100000, lakh_: 100000,
  crore: 10000000, karod: 10000000, karor: 10000000, cr: 10000000,
};

// fractional prefixes
const FIXED_FRACTIONS: Record<string, number> = { dedh: 1.5, dhai: 2.5, adhai: 2.5, aadha: 0.5, adha: 0.5, didh: 1.5, adich: 2.5 };
const MODIFIERS: Record<string, number> = { saade: 0.5, sadhe: 0.5, saadhe: 0.5, sade: 0.5, sava: 0.25, savva: 0.25, paune: -0.25, pone: -0.25, poune: -0.25 };

const RUPEE_MARKERS = new Set(["rupaye", "rupay", "rupee", "rupees", "rupya", "rupiya", "rupaiya", "rs", "inr", "₹", "rupai", "rupaya", "taka", "paise_"]);
const CONNECTORS = new Set(["aur", "and", "ani", "va"]);
const ALTERNATION = new Set(["ya", "or", "athva", "athwa", "kimva"]);

/** Devanagari word -> romanised equivalent understood above. */
const DEVANAGARI_WORDS: Record<string, string> = {
  "एक": "ek", "दो": "do", "तीन": "teen", "चार": "char", "पांच": "paanch", "पाँच": "paanch", "छह": "chhah", "छः": "chhah", "छे": "chhah",
  "सात": "saat", "आठ": "aath", "नौ": "nau", "दस": "das", "ग्यारह": "gyarah", "बारह": "barah", "तेरह": "terah", "चौदह": "chaudah",
  "पंद्रह": "pandrah", "पन्द्रह": "pandrah", "सोलह": "solah", "सत्रह": "satrah", "अठारह": "atharah", "उन्नीस": "unnis", "बीस": "bees",
  "पच्चीस": "pachchis", "तीस": "tees", "चालीस": "chalis", "पचास": "pachaas", "साठ": "saath", "सत्तर": "sattar", "अस्सी": "assi",
  "नब्बे": "nabbe", "सौ": "sau", "सो": "sau", "हज़ार": "hazaar", "हजार": "hazaar", "लाख": "lakh", "करोड़": "crore", "करोड": "crore",
  "डेढ़": "dedh", "डेढ": "dedh", "ढाई": "dhai", "अढ़ाई": "adhai", "साढ़े": "saade", "साढे": "saade", "सवा": "sava", "पौने": "paune",
  "आधा": "aadha", "रुपये": "rupaye", "रुपए": "rupaye", "रुपया": "rupaye", "रुपय": "rupaye", "या": "ya", "और": "aur",
  // Marathi
  "दोन": "don", "पाच": "pach", "सहा": "saha", "दहा": "daha", "वीस": "vees", "शंभर": "shambhar", "पन्नास": "pannas", "आणि": "ani", "किंवा": "kimva",
};

const DIGIT_MAPS: [number, number][] = [
  [0x0966, 0x096f], // Devanagari
  [0x0be6, 0x0bef], // Tamil
  [0x09e6, 0x09ef], // Bengali
  [0x0ae6, 0x0aef], // Gujarati
];

export function normaliseDigits(s: string): string {
  let out = "";
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    const m = DIGIT_MAPS.find(([a, b]) => cp >= a && cp <= b);
    out += m ? String(cp - m[0]) : ch;
  }
  return out;
}

/** Canonical spelling: lowercase, ee->i, oo->u, doubled letters collapsed. */
export function canon(w: string): string {
  return w
    .toLowerCase()
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/(.)\1+/g, "$1")
    .replace(/w/g, "v");
}

const UNIT_MAP = new Map<string, number>();
HINDI_1_99.forEach((w, i) => i > 0 && UNIT_MAP.set(canon(w), i));
for (const [w, v] of Object.entries(EXTRA_UNITS)) if (!UNIT_MAP.has(canon(w))) UNIT_MAP.set(canon(w), v);
const MULT_MAP = new Map(Object.entries(MULTIPLIERS).map(([w, v]) => [canon(w), v] as const));
const FIX_MAP = new Map(Object.entries(FIXED_FRACTIONS).map(([w, v]) => [canon(w), v] as const));
const MOD_MAP = new Map(Object.entries(MODIFIERS).map(([w, v]) => [canon(w), v] as const));
const RUPEE_SET = new Set([...RUPEE_MARKERS].map(canon));
const CONN_SET = new Set([...CONNECTORS].map(canon));
const ALT_SET = new Set([...ALTERNATION].map(canon));

type Tok =
  | { k: "num"; v: number; word: boolean; raw: string }
  | { k: "mult"; v: number; raw: string }
  | { k: "mod"; v: number; raw: string }
  | { k: "rupee"; raw: string }
  | { k: "conn"; raw: string }
  | { k: "alt"; raw: string }
  | { k: "other"; raw: string };

export function tokenize(text: string): Tok[] {
  let s = normaliseDigits(text);
  // Devanagari number words -> roman
  s = s.replace(/[\u0900-\u097F]+/g, (w) => ` ${DEVANAGARI_WORDS[w] ?? w} `);
  s = s.replace(/₹/g, " ₹ ").replace(/(\d),(?=\d)/g, "$1");
  // split "2400rs", "2k", "rs2400"
  s = s.replace(/(\d)([a-zA-Z])/g, "$1 $2").replace(/([a-zA-Z])(\d)/g, "$1 $2");
  const raw = s.split(/[\s,.!?;:"'()\-–—/]+/).filter(Boolean);
  // re-join decimals that split on "." e.g. "1.5" -> handled by not splitting digits with dot
  const toks: Tok[] = [];
  const decimalAware = normaliseDigits(text).match(/\d+\.\d+/g) ?? [];
  let decIdx = 0;
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i];
    if (/^\d+$/.test(r)) {
      // detect decimal "1.5" which split into "1","5"
      const dec = decimalAware[decIdx];
      if (dec && dec.startsWith(r + ".") && raw[i + 1] && dec === `${r}.${raw[i + 1]}`) {
        toks.push({ k: "num", v: parseFloat(dec), word: false, raw: dec });
        decIdx++;
        i++;
        continue;
      }
      toks.push({ k: "num", v: parseInt(r, 10), word: false, raw: r });
      continue;
    }
    if (r === "₹") { toks.push({ k: "rupee", raw: r }); continue; }
    const c = canon(r);
    if (RUPEE_SET.has(c)) toks.push({ k: "rupee", raw: r });
    else if (MULT_MAP.has(c)) toks.push({ k: "mult", v: MULT_MAP.get(c)!, raw: r });
    else if (FIX_MAP.has(c)) toks.push({ k: "num", v: FIX_MAP.get(c)!, word: true, raw: r });
    else if (MOD_MAP.has(c)) toks.push({ k: "mod", v: MOD_MAP.get(c)!, raw: r });
    else if (UNIT_MAP.has(c)) toks.push({ k: "num", v: UNIT_MAP.get(c)!, word: true, raw: r });
    else if (CONN_SET.has(c)) toks.push({ k: "conn", raw: r });
    else if (ALT_SET.has(c)) toks.push({ k: "alt", raw: r });
    else toks.push({ k: "other", raw: r });
  }
  return toks;
}

export interface AmountGroup {
  paise: number;
  text: string;
  strong: boolean; // has digits, multiplier, fraction or rupee marker
}

export interface ParseResult {
  amounts: AmountGroup[];
  /** best single amount in paise, or null when none/ambiguous */
  amountPaise: number | null;
  ambiguous: boolean;
  alternatives: number[];
}

/** single number words that are also common verbs/fillers ("dila do", "ek baar", "ho") */
const CONFUSABLE = new Set(["do", "ek", "don", "che", "so", "oru", "ho", "sat", "tin", "elu", "na"].map(canon));

const NON_MONEY_AFTER = new Set(
  ["tarikh", "tareekh", "tarik", "date", "din", "dino", "dinon", "baje", "ghante", "ghanta", "saal", "sal", "mahina", "mahine",
   "kilo", "kg", "kilogram", "gram", "litre", "liter", "packet", "packets", "dozen", "darjan", "baar", "bar", "minute", "hafte", "hafta",
   "november", "december", "january", "october", "tarikhko"].map(canon),
);

export function extractAmounts(text: string): AmountGroup[] {
  const toks = tokenize(text);
  const groups: AmountGroup[] = [];
  let total = 0, cur = 0, mod = 0, active = false, strong = false, words: string[] = [], wordNums = 0;
  let lastKind: "num" | "mult" | null = null;

  const flush = (nextIdx: number, rupeeAfter = false) => {
    if (active) {
      const value = total + cur;
      const next = toks[nextIdx];
      const nonMoney = !rupeeAfter && next && next.k === "other" && NON_MONEY_AFTER.has(canon(next.raw));
      if (value > 0 && !nonMoney)
        groups.push({ paise: Math.round(value * 100), text: words.join(" "), strong: strong || rupeeAfter || wordNums >= 2 || (wordNums === 1 && !CONFUSABLE.has(canon(words[0]))) });
    }
    total = 0; cur = 0; mod = 0; active = false; strong = false; words = []; lastKind = null; wordNums = 0;
  };

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.k === "num") {
      if (active && lastKind === "num") flush(i); // "800 1800" -> separate groups
      active = true;
      words.push(t.raw);
      if (!t.word || !Number.isInteger(t.v) || mod) strong = true;
      if (t.word) wordNums++;
      cur += t.v + mod;
      mod = 0;
      lastKind = "num";
    } else if (t.k === "mult") {
      if (!active && !mod) {
        const next = toks[i + 1];
        if (!(next && next.k === "rupee")) { flush(i); continue; }
      }
      active = true; strong = true;
      words.push(t.raw);
      const base = cur || 1 + mod;
      mod = 0;
      if (t.v === 100) cur = base * 100;
      else { total += base * t.v; cur = 0; }
      lastKind = "mult";
    } else if (t.k === "mod") {
      if (active) flush(i);
      mod = t.v; active = true; strong = true; words.push(t.raw);
    } else if (t.k === "conn") {
      const next = toks[i + 1];
      if (active && next && (next.k === "num" || next.k === "mod")) { words.push(t.raw); lastKind = "mult"; continue; }
      flush(i);
    } else if (t.k === "rupee") {
      if (active) flush(i + 1, true);
    } else {
      flush(i);
    }
  }
  flush(toks.length);
  return groups;
}

export function parseAmount(text: string): ParseResult {
  const all = extractAmounts(text);
  const strong = all.filter((g) => g.strong);
  const toks = tokenize(text);
  const hasAlt = toks.some((t) => t.k === "alt");
  const uniq = [...new Set(strong.map((g) => g.paise))];
  if (uniq.length === 0) return { amounts: all, amountPaise: null, ambiguous: false, alternatives: [] };
  if (uniq.length === 1) return { amounts: all, amountPaise: uniq[0], ambiguous: false, alternatives: [] };
  // more than one distinct amount: ambiguous when user said "ya/or", or simply multiple different numbers
  return { amounts: all, amountPaise: null, ambiguous: true, alternatives: hasAlt ? uniq : uniq };
}
