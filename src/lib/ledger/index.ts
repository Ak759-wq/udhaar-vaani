/**
 * Ledger: pure financial calculations. All money is stored as integer paise.
 * No floating point arithmetic is ever applied to stored balances.
 */

export type LangCode = "hi" | "bho" | "mr" | "ta" | "en";

export const LANGUAGES: Record<LangCode, { label: string; native: string }> = {
  hi: { label: "Hindi", native: "हिंदी" },
  bho: { label: "Bhojpuri", native: "भोजपुरी" },
  mr: { label: "Marathi", native: "मराठी" },
  ta: { label: "Tamil", native: "தமிழ்" },
  en: { label: "English", native: "English" },
};

export interface Customer {
  id: string;
  name: string; // display name incl. honorific e.g. "Sharma ji"
  phone?: string; // digits with country code, e.g. 919876543210
  language: LangCode;
  createdAt: string; // ISO
  lastReminderAt?: string;
  /** optional udhaar limit; confirming credit beyond it shows a warning (never blocks) */
  creditLimitPaise?: number;
}

export type TxType = "credit" | "payment";

export interface Transaction {
  id: string;
  customerId: string;
  type: TxType; // credit = udhaar given, payment = money received
  amountPaise: number;
  at: string; // ISO
  note?: string;
  source: "voice" | "typed" | "verified_claim" | "seed" | "reversal";
  transcript?: string;
  /** optional due date for a credit, local calendar date YYYY-MM-DD */
  dueDate?: string;
  /** set on a reversal entry: id of the transaction it cancels (undo never deletes) */
  reversalOf?: string;
}

export type ClaimStatus = "pending" | "verified" | "rejected";

export interface PaymentClaim {
  id: string;
  customerId: string;
  amountPaise: number;
  previousBalancePaise: number;
  proposedBalancePaise: number;
  transcript: string;
  language?: string;
  status: ClaimStatus;
  at: string;
  resolvedAt?: string;
}

export class LedgerError extends Error {}

export function assertPaise(amount: number): void {
  if (!Number.isInteger(amount)) throw new LedgerError("Amount must be integer paise");
  if (amount <= 0) throw new LedgerError("Amount must be positive");
  if (amount > 1_00_00_000_00) throw new LedgerError("Amount too large"); // ₹1 crore cap
}

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) throw new LedgerError("Invalid amount");
  return Math.round(rupees * 100);
}

export function formatINR(paise: number, opts: { symbol?: boolean } = {}): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const p = abs % 100;
  const s = rupees.toLocaleString("en-IN") + (p ? "." + String(p).padStart(2, "0") : "");
  return `${sign}${opts.symbol === false ? "" : "₹"}${s}`;
}

export function balanceOf(txs: Transaction[], customerId: string): number {
  let bal = 0;
  for (const t of txs) {
    if (t.customerId !== customerId) continue;
    bal += t.type === "credit" ? t.amountPaise : -t.amountPaise;
  }
  return bal;
}

export function makeTx(
  input: Omit<Transaction, "id" | "at"> & { id?: string; at?: string },
): Transaction {
  assertPaise(input.amountPaise);
  return {
    ...input,
    id: input.id ?? uid("tx"),
    at: input.at ?? new Date().toISOString(),
  };
}

/** Returns the proposed balance after a payment claim; never mutates anything. */
export function proposeClaim(
  txs: Transaction[],
  customerId: string,
  claimedPaise: number,
  transcript: string,
  language?: string,
): PaymentClaim {
  assertPaise(claimedPaise);
  const prev = balanceOf(txs, customerId);
  return {
    id: uid("claim"),
    customerId,
    amountPaise: claimedPaise,
    previousBalancePaise: prev,
    proposedBalancePaise: prev - claimedPaise,
    transcript,
    language,
    status: "pending",
    at: new Date().toISOString(),
  };
}

/** Converts a verified claim into a payment transaction. Only call after shopkeeper verification. */
export function verifyClaim(claim: PaymentClaim): { claim: PaymentClaim; tx: Transaction } {
  if (claim.status !== "pending") throw new LedgerError("Claim already resolved");
  const tx = makeTx({
    customerId: claim.customerId,
    type: "payment",
    amountPaise: claim.amountPaise,
    source: "verified_claim",
    transcript: claim.transcript,
    note: "Customer voice claim — verified by shopkeeper",
  });
  return { claim: { ...claim, status: "verified", resolvedAt: tx.at }, tx };
}

export function rejectClaim(claim: PaymentClaim): PaymentClaim {
  if (claim.status !== "pending") throw new LedgerError("Claim already resolved");
  return { ...claim, status: "rejected", resolvedAt: new Date().toISOString() };
}

export interface DashboardStats {
  totalOutstandingPaise: number;
  collectedThisMonthPaise: number;
  creditThisMonthPaise: number;
  customersPending: number;
  needReminder: { customer: Customer; balancePaise: number; daysSinceLastActivity: number; overdue: boolean }[];
}

const DAY = 86_400_000;

export function dashboardStats(
  customers: Customer[],
  txs: Transaction[],
  now: Date = new Date(),
  reminderAfterDays = 7,
): DashboardStats {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  let totalOutstandingPaise = 0;
  let customersPending = 0;
  let collectedThisMonthPaise = 0;
  let creditThisMonthPaise = 0;
  const needReminder: DashboardStats["needReminder"] = [];

  for (const t of activeTxs(txs)) {
    const ts = new Date(t.at).getTime();
    if (ts >= monthStart && ts <= now.getTime()) {
      if (t.type === "payment") collectedThisMonthPaise += t.amountPaise;
      else creditThisMonthPaise += t.amountPaise;
    }
  }

  for (const c of customers) {
    const bal = balanceOf(txs, c.id);
    if (bal > 0) {
      totalOutstandingPaise += bal;
      customersPending++;
      const own = txs.filter((t) => t.customerId === c.id);
      const lastPayment = own
        .filter((t) => t.type === "payment")
        .reduce((m, t) => Math.max(m, new Date(t.at).getTime()), 0);
      const lastReminder = c.lastReminderAt ? new Date(c.lastReminderAt).getTime() : 0;
      const firstCredit = own
        .filter((t) => t.type === "credit")
        .reduce((m, t) => Math.min(m, new Date(t.at).getTime()), Infinity);
      const lastActivity = Math.max(lastPayment, lastReminder, firstCredit === Infinity ? 0 : firstCredit);
      const days = Math.floor((now.getTime() - lastActivity) / DAY);
      const overdue = isOverdue(txs, c.id, now);
      const remindedRecently = lastReminder > 0 && now.getTime() - lastReminder < 2 * DAY;
      if (days >= reminderAfterDays || (overdue && !remindedRecently))
        needReminder.push({ customer: c, balancePaise: bal, daysSinceLastActivity: days, overdue });
    }
  }
  // overdue first, then biggest balance
  needReminder.sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.balancePaise - a.balancePaise);
  return { totalOutstandingPaise, collectedThisMonthPaise, creditThisMonthPaise, customersPending, needReminder };
}

/** Transactions that still count: drops reversal entries and the entries they cancelled (they net to zero). */
export function activeTxs(txs: Transaction[]): Transaction[] {
  const reversed = new Set(txs.filter((t) => t.reversalOf).map((t) => t.reversalOf!));
  return txs.filter((t) => !t.reversalOf && !reversed.has(t.id));
}

export function isReversed(txs: Transaction[], id: string): boolean {
  return txs.some((t) => t.reversalOf === id);
}

/** Most recent entry that can still be undone (not seed data, not a reversal, not already reversed). */
export function lastUndoable(txs: Transaction[]): Transaction | null {
  let best: Transaction | null = null;
  let bestIdx = -1;
  txs.forEach((t, i) => {
    if (t.source === "seed" || t.source === "reversal" || t.reversalOf || isReversed(txs, t.id)) return;
    if (!best || t.at > best.at || (t.at === best.at && i > bestIdx)) { best = t; bestIdx = i; }
  });
  return best;
}

/** Undo = a new opposite entry pointing at the original. The original stays in the ledger. */
export function makeReversal(original: Transaction, txs: Transaction[] = []): Transaction {
  if (original.reversalOf) throw new LedgerError("A reversal cannot be reversed");
  if (isReversed(txs, original.id)) throw new LedgerError("Entry already reversed");
  return makeTx({
    customerId: original.customerId,
    type: original.type === "credit" ? "payment" : "credit",
    amountPaise: original.amountPaise,
    source: "reversal",
    reversalOf: original.id,
    note: "Galti sudhaari · Undo",
  });
}

/** Local calendar date YYYY-MM-DD (the shopkeeper's day, not UTC). */
export function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface UnpaidLot { txId: string; at: string; dueDate?: string; paise: number; ageDays: number }

/** FIFO: payments settle the oldest credits first; returns what is still unpaid, oldest first. */
export function unpaidLots(txs: Transaction[], customerId: string, now: Date = new Date()): UnpaidLot[] {
  const own = activeTxs(txs).filter((t) => t.customerId === customerId).sort((a, b) => a.at.localeCompare(b.at));
  const lots: UnpaidLot[] = [];
  let credit = 0; // advance paid before any credit
  for (const t of own) {
    if (t.type === "credit") {
      let p = t.amountPaise;
      if (credit > 0) { const use = Math.min(credit, p); p -= use; credit -= use; }
      if (p > 0) lots.push({ txId: t.id, at: t.at, dueDate: t.dueDate, paise: p, ageDays: Math.max(0, Math.floor((now.getTime() - new Date(t.at).getTime()) / DAY)) });
    } else {
      let p = t.amountPaise;
      while (p > 0 && lots.length) {
        const use = Math.min(p, lots[0].paise);
        lots[0].paise -= use; p -= use;
        if (lots[0].paise === 0) lots.shift();
      }
      credit += p;
    }
  }
  return lots;
}

/** Default credit term when no due date was spoken. */
export const DEFAULT_TERM_DAYS = 30;

function lotOverdue(l: UnpaidLot, today: string): boolean {
  return l.dueDate ? l.dueDate < today : l.ageDays > DEFAULT_TERM_DAYS;
}

export function isOverdue(txs: Transaction[], customerId: string, now: Date = new Date()): boolean {
  const today = localDate(now);
  return unpaidLots(txs, customerId, now).some((l) => lotOverdue(l, today));
}

export interface AgeingRow {
  customer: Customer;
  balancePaise: number;
  buckets: { d0_7: number; d8_30: number; d30p: number };
  oldestDays: number;
  overdue: boolean;
  overduePaise: number;
  /** earliest due date among unpaid credits */
  nextDue?: string;
  overLimit: boolean;
}

export interface Ageing {
  rows: AgeingRow[];
  totals: { d0_7: number; d8_30: number; d30p: number };
  overduePaise: number;
  overdueCount: number;
}

export function ageing(customers: Customer[], txs: Transaction[], now: Date = new Date()): Ageing {
  const today = localDate(now);
  const totals = { d0_7: 0, d8_30: 0, d30p: 0 };
  let overduePaise = 0;
  const rows: AgeingRow[] = [];
  for (const c of customers) {
    const bal = balanceOf(txs, c.id);
    if (bal <= 0) continue;
    const lots = unpaidLots(txs, c.id, now);
    const b = { d0_7: 0, d8_30: 0, d30p: 0 };
    let od = 0;
    for (const l of lots) {
      if (l.ageDays <= 7) b.d0_7 += l.paise; else if (l.ageDays <= 30) b.d8_30 += l.paise; else b.d30p += l.paise;
      if (lotOverdue(l, today)) od += l.paise;
    }
    totals.d0_7 += b.d0_7; totals.d8_30 += b.d8_30; totals.d30p += b.d30p;
    overduePaise += od;
    const dues = lots.map((l) => l.dueDate).filter((d): d is string => !!d).sort();
    rows.push({
      customer: c, balancePaise: bal, buckets: b, oldestDays: lots[0]?.ageDays ?? 0, overdue: od > 0, overduePaise: od, nextDue: dues[0],
      overLimit: !!c.creditLimitPaise && bal > c.creditLimitPaise,
    });
  }
  rows.sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.balancePaise - a.balancePaise);
  return { rows, totals, overduePaise, overdueCount: rows.filter((r) => r.overdue).length };
}

export interface DailySummary {
  date: string;
  givenTodayPaise: number;
  collectedTodayPaise: number;
  entriesToday: number;
  totalOutstandingPaise: number;
  customersWithDues: number;
  topDues: { customerId: string; name: string; balancePaise: number }[];
}

/** "Aaj ka hisaab": today's udhaar and collections (shopkeeper's local day), plus the top 3 dues. */
export function dailySummary(customers: Customer[], txs: Transaction[], now: Date = new Date()): DailySummary {
  const today = localDate(now);
  let given = 0, collected = 0, entries = 0;
  for (const t of activeTxs(txs)) {
    if (localDate(new Date(t.at)) !== today) continue;
    entries++;
    if (t.type === "credit") given += t.amountPaise; else collected += t.amountPaise;
  }
  const dues = customers.map((c) => ({ customerId: c.id, name: c.name, balancePaise: balanceOf(txs, c.id) })).filter((d) => d.balancePaise > 0);
  dues.sort((a, b) => b.balancePaise - a.balancePaise);
  return {
    date: today, givenTodayPaise: given, collectedTodayPaise: collected, entriesToday: entries,
    totalOutstandingPaise: dues.reduce((s, d) => s + d.balancePaise, 0), customersWithDues: dues.length, topDues: dues.slice(0, 3),
  };
}

export function summarySpeech(s: DailySummary): string {
  const top = s.topDues.length ? ` Sabse zyada baaki: ${s.topDues.map((d) => `${d.name} ${formatINR(d.balancePaise)}`).join(", ")}.` : "";
  const today = s.entriesToday === 0
    ? "Aaj abhi tak koi nayi entry nahi hui."
    : `Aaj ${formatINR(s.givenTodayPaise)} udhaar diya aur ${formatINR(s.collectedTodayPaise)} wapas mila.`;
  return `${today} Kul baaki ${formatINR(s.totalOutstandingPaise)} hai, ${s.customersWithDues} grahakon par.${top}`;
}

/** Warning text when a credit would take a customer past their optional limit (null = fine). */
export function creditLimitWarning(c: Customer, txs: Transaction[], addPaise: number): string | null {
  if (!c.creditLimitPaise) return null;
  const next = balanceOf(txs, c.id) + addPaise;
  if (next <= c.creditLimitPaise) return null;
  return `Dhyan dein: ${c.name} ki udhaar seema ${formatINR(c.creditLimitPaise)} hai — naya baaki ${formatINR(next)} ho jayega.`;
}

export function uid(prefix = "id"): string {
  const r =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${r}`;
}
