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
}

export type TxType = "credit" | "payment";

export interface Transaction {
  id: string;
  customerId: string;
  type: TxType; // credit = udhaar given, payment = money received
  amountPaise: number;
  at: string; // ISO
  note?: string;
  source: "voice" | "typed" | "verified_claim" | "seed";
  transcript?: string;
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
  needReminder: { customer: Customer; balancePaise: number; daysSinceLastActivity: number }[];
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

  for (const t of txs) {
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
      if (days >= reminderAfterDays) needReminder.push({ customer: c, balancePaise: bal, daysSinceLastActivity: days });
    }
  }
  needReminder.sort((a, b) => b.balancePaise - a.balancePaise);
  return { totalOutstandingPaise, collectedThisMonthPaise, creditThisMonthPaise, customersPending, needReminder };
}

export function uid(prefix = "id"): string {
  const r =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${r}`;
}
