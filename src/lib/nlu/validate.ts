/**
 * Validation + decision layer. Takes an NLU result (from an LLM or the rule engine), cross-checks it
 * against the deterministic parsers and the ledger, and decides the next conversational step.
 * Golden rule: never silently guess money. Every write goes through an explicit confirmation.
 */
import { balanceOf, formatINR, type Customer, type Transaction } from "../ledger";
import { parseAmount } from "./numbers";
import { bestMatches, findCustomerInText, guessNameFromText } from "./names";
import { ruleIntent } from "./rules";
import type { Intent, NluResult } from "./schema";

export type MoneyIntent = "add_credit" | "record_payment" | "customer_payment_claim";

export interface Pending {
  intent?: Intent;
  customerId?: string;
  customerName?: string;
  newCustomer?: boolean;
  amountPaise?: number;
  /** customer we asked "Kya aap X ki baat kar rahe hain?" about */
  suggestedCustomerId?: string;
}

export type ClarifyReason = "amount" | "amount_choice" | "customer" | "customer_choice" | "intent";

export type Decision =
  | {
      kind: "confirm";
      intent: "add_credit" | "record_payment";
      customerId: string | null;
      customerName: string;
      newCustomer: boolean;
      amountPaise: number;
      prompt: string;
    }
  | { kind: "clarify"; reason: ClarifyReason; question: string; options: { label: string; value: string }[]; pending: Pending }
  | { kind: "balance"; customerId: string; balancePaise: number; speech: string }
  | { kind: "reminder"; customerId: string; speech: string }
  | { kind: "claim"; customerId: string; amountPaise: number; speech: string }
  | { kind: "info"; speech: string };

export interface DecideContext {
  customers: Customer[];
  txs: Transaction[];
  mode: "shopkeeper" | "customer";
  /** in customer-reply mode, the customer whose reply is being recorded */
  customerId?: string;
}

const MONEY: Intent[] = ["add_credit", "record_payment", "customer_payment_claim"];
const STRONG_MATCH = 0.86;
const WEAK_MATCH = 0.6;

const rs = (p: number) => formatINR(p);

export function confirmPrompt(intent: "add_credit" | "record_payment", name: string, paise: number, isNew: boolean): string {
  if (intent === "add_credit")
    return isNew
      ? `${name} naye grahak hain. Naya khata kholkar ${rs(paise)} jod doon?`
      : `${name} ke khate mein ${rs(paise)} jod doon?`;
  return `${name} se ${rs(paise)} jama kar loon?`;
}

function resolveCustomer(
  nlu: NluResult,
  transcript: string,
  customers: Customer[],
): { customer?: Customer; suggestion?: Customer; newName?: string } {
  const candidates: { c: Customer; score: number }[] = [];
  if (nlu.customer) for (const m of bestMatches(nlu.customer, customers)) candidates.push({ c: m.item, score: m.score });
  const inText = findCustomerInText(transcript, customers);
  if (inText) candidates.push({ c: inText.item, score: inText.score });
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (best && best.score >= STRONG_MATCH) return { customer: best.c };
  if (best && best.score >= WEAK_MATCH) return { suggestion: best.c };
  const newName = nlu.customer ?? guessNameFromText(transcript) ?? undefined;
  return { newName: newName || undefined };
}

export function decide(nlu: NluResult, transcript: string, ctx: DecideContext, pending: Pending = {}): Decision {
  const parsed = parseAmount(transcript);
  const rule = ruleIntent(transcript, ctx.mode);

  // ---------- intent ----------
  let intent: Intent = nlu.intent;
  if (intent === "unknown" || intent === "confirm" || intent === "deny" || intent === "edit") {
    if (rule !== "unknown" && rule !== "confirm" && rule !== "deny") intent = rule;
  }
  if ((intent === "unknown" || intent === "confirm" || intent === "deny") && pending.intent) intent = pending.intent;
  if (ctx.mode === "customer") intent = "customer_payment_claim";
  // LLM and rules disagree between credit and payment -> ask (money direction matters)
  if (
    nlu.engine !== "rules" &&
    (nlu.intent === "add_credit" || nlu.intent === "record_payment") &&
    (rule === "add_credit" || rule === "record_payment") &&
    nlu.intent !== rule &&
    !pending.intent
  ) {
    return {
      kind: "clarify",
      reason: "intent",
      question: "Udhaar likhna hai ya payment jama karni hai?",
      options: [
        { label: "Udhaar likho · Add credit", value: "add_credit" },
        { label: "Payment jama · Record payment", value: "record_payment" },
      ],
      pending: { ...pending },
    };
  }

  if (intent === "unknown") {
    return {
      kind: "clarify",
      reason: "intent",
      question: nlu.clarifying_question ?? "Maaf kijiye, samajh nahi aaya. Kripya dobara boliye — jaise 'Sharma ji ka do sau udhaar likho'.",
      options: [],
      pending: { ...pending },
    };
  }

  // ---------- customer ----------
  let customer: Customer | undefined = pending.customerId ? ctx.customers.find((c) => c.id === pending.customerId) : undefined;
  let newName: string | undefined = pending.newCustomer ? pending.customerName : undefined;
  if (ctx.mode === "customer" && ctx.customerId) customer = ctx.customers.find((c) => c.id === ctx.customerId);
  if (!customer && !newName) {
    const r = resolveCustomer(nlu, transcript, ctx.customers);
    if (r.customer) customer = r.customer;
    else if (r.suggestion) {
      return {
        kind: "clarify",
        reason: "customer_choice",
        question: `Kya aap ${r.suggestion.name} ki baat kar rahe hain?`,
        options: [
          { label: `Haan, ${r.suggestion.name}`, value: "yes" },
          { label: "Nahi · No", value: "no" },
        ],
        pending: { ...pending, intent, suggestedCustomerId: r.suggestion.id, amountPaise: pending.amountPaise ?? safeAmount(nlu, parsed) ?? undefined },
      };
    } else if (r.newName && intent === "add_credit") newName = r.newName;
  }

  if (!customer && !newName) {
    return {
      kind: "clarify",
      reason: "customer",
      question:
        intent === "add_credit" ? "Kis grahak ke khate mein? Kripya naam batayein." : "Yeh grahak khate mein nahi mila. Kripya naam dobara batayein.",
      options: [],
      pending: { ...pending, intent, amountPaise: pending.amountPaise ?? safeAmount(nlu, parsed) ?? undefined },
    };
  }

  // ---------- non-money intents ----------
  if (intent === "check_balance" && customer) {
    const bal = balanceOf(ctx.txs, customer.id);
    const speech =
      bal > 0 ? `${customer.name} ka ${rs(bal)} baaki hai.` : bal < 0 ? `${customer.name} ka ${rs(-bal)} advance jama hai.` : `${customer.name} ka koi baaki nahi hai. Khata saaf hai!`;
    return { kind: "balance", customerId: customer.id, balancePaise: bal, speech };
  }
  if (intent === "send_reminder" && customer) {
    const bal = balanceOf(ctx.txs, customer.id);
    if (bal <= 0) return { kind: "info", speech: `${customer.name} ka koi baaki nahi hai, reminder ki zaroorat nahi.` };
    return { kind: "reminder", customerId: customer.id, speech: `${customer.name} ke liye reminder taiyaar kar rahi hoon.` };
  }
  if (!MONEY.includes(intent)) return { kind: "info", speech: "Yeh grahak khate mein nahi mila." };

  // ---------- amount (never guess) ----------
  const name = customer?.name ?? newName!;
  const base: Pending = { ...pending, intent, customerId: customer?.id, customerName: name, newCustomer: !customer };
  if (parsed.ambiguous) {
    return {
      kind: "clarify",
      reason: "amount_choice",
      question: `Aapne ${parsed.alternatives.map(rs).join(" kaha ya ")}?`,
      options: parsed.alternatives.map((a) => ({ label: rs(a), value: `paise:${a}` })),
      pending: base,
    };
  }
  const aiPaise = nlu.amount != null ? Math.round(nlu.amount * 100) : null;
  // weak groups (e.g. a lone "do") never stand alone; they may only corroborate the AI's amount
  const weakAgrees = aiPaise != null && parsed.amounts.some((g) => !g.strong && g.paise === aiPaise);
  const parserPaise = parsed.amountPaise ?? (weakAgrees ? aiPaise : null);
  let amount: number | null = null;
  if (aiPaise != null && parserPaise != null && aiPaise !== parserPaise) {
    const opts = [parserPaise, aiPaise].sort((a, b) => a - b);
    return {
      kind: "clarify",
      reason: "amount_choice",
      question: `Aapne ${rs(opts[0])} kaha ya ${rs(opts[1])}?`,
      options: opts.map((a) => ({ label: rs(a), value: `paise:${a}` })),
      pending: base,
    };
  }
  amount = parserPaise ?? (aiPaise != null && nlu.confidence >= 0.85 ? aiPaise : null) ?? pending.amountPaise ?? null;
  if (amount == null || amount <= 0) {
    return { kind: "clarify", reason: "amount", question: "Kripya amount ek baar dobara batayein.", options: [], pending: base };
  }
  if (nlu.engine !== "rules" && nlu.confidence < 0.5 && parserPaise == null) {
    return { kind: "clarify", reason: "amount", question: nlu.clarifying_question ?? "Kripya amount ek baar dobara batayein.", options: [], pending: base };
  }

  if (intent === "customer_payment_claim") {
    if (!customer) return { kind: "info", speech: "Pehle grahak chunein." };
    return {
      kind: "claim",
      customerId: customer.id,
      amountPaise: amount,
      speech: `${customer.name} keh rahe hain unhone ${rs(amount)} de diye. Kripya verify karein.`,
    };
  }
  const i = intent as "add_credit" | "record_payment";
  return { kind: "confirm", intent: i, customerId: customer?.id ?? null, customerName: name, newCustomer: !customer, amountPaise: amount, prompt: confirmPrompt(i, name, amount, !customer) };
}

function safeAmount(nlu: NluResult, parsed: ReturnType<typeof parseAmount>): number | null {
  if (parsed.ambiguous) return null;
  void nlu;
  return parsed.amountPaise;
}

/**
 * Apply a clarification answer (spoken/typed text or a tapped option value) to a pending state.
 * Returns an updated Pending + a synthetic transcript to re-run decide() with.
 */
export function applyClarification(
  reason: ClarifyReason,
  pending: Pending,
  answer: string,
  ctx: DecideContext,
): { pending: Pending; transcript: string; cancelled?: boolean } {
  const a = answer.trim();
  if (reason === "amount_choice" || reason === "amount") {
    // tapped option -> exact paise; anything typed/spoken is parsed as rupees
    if (/^paise:\d+$/.test(a)) return { pending: { ...pending, amountPaise: parseInt(a.slice(6), 10) }, transcript: "" };
    const p = parseAmount(a);
    const v = p.amountPaise ?? (p.amounts.length === 1 ? p.amounts[0].paise : null); // explicit answer to "how much?"
    if (v != null && !p.ambiguous) return { pending: { ...pending, amountPaise: v }, transcript: "" };
    if (/^(nahi|cancel|rehne do|nahin)/i.test(a)) return { pending, transcript: "", cancelled: true };
    return { pending: { ...pending, amountPaise: undefined }, transcript: a };
  }
  if (reason === "customer_choice") {
    const yn = /^(yes|haan|ha|han|ji|theek|sahi|ho|hoy|हाँ|हां)/i.test(a) ? "yes" : /^(no|nahi|nahin|na|नहीं)/i.test(a) ? "no" : null;
    if (yn === "yes" && pending.suggestedCustomerId)
      return { pending: { ...pending, customerId: pending.suggestedCustomerId, suggestedCustomerId: undefined }, transcript: "" };
    if (yn === "no") {
      // treat the remainder (e.g. "nahi, Verma ji") as a new name
      const rest = a.replace(/^(no|nahi|nahin|na|नहीं)[\s,]*/i, "");
      const m = rest ? findCustomerInText(rest, ctx.customers) : null;
      if (m && m.score >= STRONG_MATCH) return { pending: { ...pending, customerId: m.item.id, suggestedCustomerId: undefined }, transcript: "" };
      const nn = rest ? guessNameFromText(rest + " ka") : null;
      if (nn) return { pending: { ...pending, customerName: nn, newCustomer: true, suggestedCustomerId: undefined }, transcript: "" };
      return { pending: { ...pending, suggestedCustomerId: undefined }, transcript: "", cancelled: !rest };
    }
    return { pending: { ...pending, suggestedCustomerId: undefined }, transcript: a };
  }
  if (reason === "customer") {
    const m = findCustomerInText(a, ctx.customers);
    if (m && m.score >= STRONG_MATCH) return { pending: { ...pending, customerId: m.item.id }, transcript: "" };
    const nn = guessNameFromText(/\s(ka|ki|ke|ko)\b/.test(a) ? a : a + " ka");
    if (nn && pending.intent === "add_credit") return { pending: { ...pending, customerName: nn, newCustomer: true }, transcript: "" };
    return { pending, transcript: a };
  }
  if (reason === "intent") {
    if (a === "add_credit" || a === "record_payment") return { pending: { ...pending, intent: a }, transcript: "" };
    return { pending, transcript: a };
  }
  return { pending, transcript: a };
}

/** Builds an empty NLU result used when re-running decide() purely from pending state. */
export function emptyNlu(): NluResult {
  return { intent: "unknown", customer: null, amount: null, date: null, language: null, confidence: 1, ambiguities: [], clarifying_question: null, engine: "rules" };
}
