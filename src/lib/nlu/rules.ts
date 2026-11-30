/**
 * Deterministic rule-based understanding. Used (a) for instant yes/no detection during
 * confirmation, (b) as a validator next to the AI, and (c) as a labelled fallback when the
 * chat model is unreachable. It never invents an amount: amounts come only from parseAmount.
 */
import { parseAmount } from "./numbers";
import { parseDueDate, stripDueDate } from "./dates";
import { findCustomerInText, guessNameFromText, normName } from "./names";
import type { Intent, NluResult } from "./schema";

const has = (t: string, words: string[]) => words.some((w) => new RegExp(`(^|\\s)${w}(\\s|$)`).test(t));

const YES = ["haan", "ha", "han", "haa", "haanji", "ji haan", "ji ha", "theek hai", "thik hai", "thik", "theek", "sahi", "sahi hai", "ok", "okay", "yes", "kar do", "kardo", "bilkul", "jod do", "bhej do", "save karo", "ho", "hoy", "aamaa", "aama", "seri", "confirm", "haan ji", "hm", "hmm", "ji"];
const NO = ["nahi", "nahin", "na", "nai", "no", "mat", "mat karo", "galat", "cancel", "rehne do", "ruko", "nako", "illa", "venda", "nahi nahi"];

const DEVA_YES = /^(हाँ|हां|हा|जी|जी हाँ|ठीक है|सही|हो|ஆமா|ஆம்)/;
const DEVA_NO = /^(नहीं|नही|ना|मत|नको|இல்லை|வேண்டாம்)/;

export function yesNo(text: string): "confirm" | "deny" | null {
  const raw = text.trim();
  if (DEVA_NO.test(raw)) return "deny";
  if (DEVA_YES.test(raw)) return "confirm";
  const t = normName(raw);
  if (!t) return null;
  const words = t.split(" ");
  if (words.length > 6) return null;
  const starts = (w: string) => t === w || t.startsWith(w + " ");
  if (NO.map(normName).some(starts)) return "deny";
  if (YES.map(normName).some(starts)) return "confirm";
  return null;
}

// matched on normName() output: lowercase, doubled letters collapsed (aaj -> aj, hisaab -> hisab, summary -> sumary)
const UNDO_RE = /(^|\s)(galti|galati|undo|pichli entry|pichhli entry|pichle entry|last entry|akhri entry|aakhri entry|entry (cancel|hatao|hata do|mitao|mita do|vapas|delete|undo))(\s|$)/;
const SUMMARY_RE = /(^|\s)(aj ka hisab|aj ka hisaab|aj ka sumary|aj ki report|aj ka khata|aj kitna (mila|aya|udhar)|din ka hisab|todays sumary|today s sumary|today sumary|daily sumary|sumary of today|aj ka total)(\s|$)/;
const BULK_RE = /(^|\s)(sabko|sab ko|sabhi ko|sabhiko|sare grahakon ko|sab grahakon ko|everyone|all customers|bulk)(\s|$)/;
const STATEMENT_RE = /(^|\s)(statement|bahi khata bhejo|khata bhejo|khata share|hisab bhejo|hisab share|parchi bhejo)(\s|$)/;
const NEWCUST_RE = /(^|\s)(naya grahak|naye grahak|nayi grahak|new customer|naya customer|grahak jodo|grahak banao|grahak add)(\s|$)/;

export function ruleIntent(text: string, mode: "shopkeeper" | "customer" = "shopkeeper"): Intent {
  const t = normName(text);
  if (mode === "shopkeeper") {
    if (UNDO_RE.test(t) || /गलती|पिछली एंट्री/.test(text)) return "undo";
    if (SUMMARY_RE.test(t) || /आज का हिसाब/.test(text)) return "daily_summary";
  }
  const yn = yesNo(text);
  if (yn) return yn;
  if (mode === "shopkeeper") {
    if (NEWCUST_RE.test(t) || /नया ग्राहक/.test(text)) return "add_customer";
    if (STATEMENT_RE.test(t)) return "share_statement";
    if (BULK_RE.test(t) && (has(t, ["yad", "reminder", "remind", "tagada", "message", "msg"]) || /याद|रिमाइंडर/.test(text))) return "bulk_reminder";
  }
  const devaPaid = /(दे दिए|दे दिया|भेज दिए|जमा|चुका)/.test(text);
  if (mode === "customer" || has(t, ["maine", "mene", "humne", "hamne", "nan", "naan"]) ) {
    if (has(t, ["de diye", "de diya", "de dia", "bhej diye", "bhej diya", "paid", "pay kar diya", "kar diya", "chuka diya", "jama kar diya", "de dihni", "de dele", "dile", "kuduthen", "koduthen"]) || devaPaid)
      return "customer_payment_claim";
  }
  if (has(t, ["yad", "yaad", "yad dila", "reminder", "remind", "tagada", "message bhejo", "msg bhejo", "yad karvao", "athvan", "nyabagam"]) || /याद|रिमाइंडर/.test(text))
    return "send_reminder";
  if (has(t, ["kitna", "kitne", "baki", "bakaya", "balance", "hisab", "kiti", "evlo", "evvalavu"]) || /कितना|बाकी|बाक़ी/.test(text))
    return "check_balance";
  if (has(t, ["jama", "de gaye", "de gaya", "de gai", "de diye", "de diya", "chukaya", "chuka diya", "paid", "payment mila", "mil gaye", "vapas", "lauta", "wapas", "received"]) || devaPaid)
    return "record_payment";
  if (has(t, ["udhar", "udhaar", "likh", "likho", "likh do", "jod", "jod do", "add", "credit", "le gaye", "le gaya", "le gai", "khate me", "saman", "kadan", "baki likho"]) || /उधार|लिख|जोड़/.test(text))
    return "add_credit";
  if (has(t, ["badlo", "change", "edit", "thoda", "aur polite", "chhota", "short"])) return "edit";
  return "unknown";
}

export function detectLang(text: string): string {
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/(आहे|नको|किती|दोन|शंभर|आणि)/.test(text)) return "mr";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  const t = normName(text);
  if (has(t, ["ba", "rauaa", "raua", "hamar", "dihin", "dele", "bate"])) return "bho";
  if (has(t, ["ahe", "nako", "kiti", "dila", "shambhar"])) return "mr";
  if (has(t, ["anna", "rupai", "kuduthen", "evlo", "illa", "nooru", "aayiram"])) return "ta";
  if (has(t, ["ka", "ki", "ke", "hai", "ko", "ji", "kitna", "diye", "udhaar", "udhar"])) return "hi";
  return "en";
}

export function ruleUnderstand(
  text: string,
  customers: { name: string }[],
  mode: "shopkeeper" | "customer" = "shopkeeper",
): NluResult {
  const intent = ruleIntent(text, mode);
  const p = parseAmount(stripDueDate(text));
  const match = findCustomerInText(text, customers);
  // keep the spoken name unless it's a confident match, so validation can ask "Kya aap X ki baat kar rahe hain?"
  const customer = match && match.score >= 0.86 ? match.item.name : guessNameFromText(text) ?? match?.item.name ?? null;
  const ambiguities: string[] = [];
  let q: string | null = null;
  if (p.ambiguous) {
    ambiguities.push("amount");
    q = `Aapne ${p.alternatives.map((a) => "₹" + (a / 100).toLocaleString("en-IN")).join(" kaha ya ")}?`;
  }
  const strongWeak = p.amountPaise;
  return {
    intent,
    customer,
    amount: strongWeak != null ? strongWeak / 100 : null,
    date: parseDueDate(text),
    language: detectLang(text),
    confidence: intent === "unknown" ? 0.2 : match && match.score < 0.9 ? 0.6 : 0.75,
    ambiguities,
    clarifying_question: q,
    engine: "rules",
  };
}
