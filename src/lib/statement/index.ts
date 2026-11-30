/** Khata statements: WhatsApp-ready text per customer and a CSV export of the whole ledger. */
import { balanceOf, formatINR, isReversed, type Customer, type Transaction } from "../ledger";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

export function txLabel(t: Transaction, all: Transaction[] = []): string {
  if (t.reversalOf) return "Sudhaar (undo)";
  const base = t.type === "credit" ? "Udhaar" : t.source === "verified_claim" ? "Jama (verified)" : "Jama";
  return isReversed(all, t.id) ? `${base} (cancelled)` : base;
}

/** Plain text (no emoji, WhatsApp *bold*) so it reads well on any phone. */
export function statementText(c: Customer, txs: Transaction[], shopName: string, opts: { now?: Date; upiLine?: string; limit?: number } = {}): string {
  const own = txs.filter((t) => t.customerId === c.id).sort((a, b) => a.at.localeCompare(b.at));
  const shown = own.slice(-(opts.limit ?? 20));
  const credits = own.filter((t) => t.type === "credit").reduce((s, t) => s + t.amountPaise, 0);
  const payments = own.filter((t) => t.type === "payment").reduce((s, t) => s + t.amountPaise, 0);
  const bal = balanceOf(txs, c.id);
  const lines = [
    `*${shopName} — Khata statement*`,
    `${c.name} · ${(opts.now ?? new Date()).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`,
    "",
    ...(own.length > shown.length ? [`(pichhli ${shown.length} entries)`] : []),
    ...shown.map((t) => `${day(t.at)}  ${txLabel(t, txs)}  ${t.type === "credit" ? "+" : "-"}${formatINR(t.amountPaise)}${t.note && !t.reversalOf ? `  (${t.note})` : ""}`),
    "",
    `Kul udhaar ${formatINR(credits)} · Kul jama ${formatINR(payments)}`,
    bal > 0 ? `*Baaki: ${formatINR(bal)}*` : bal < 0 ? `*Advance: ${formatINR(-bal)}*` : "*Khata saaf hai. Dhanyavaad!*",
  ];
  if (opts.upiLine && bal > 0) lines.push("", opts.upiLine);
  return lines.join("\n");
}

function csvCell(v: string | number | undefined): string {
  const s = v === undefined ? "" : String(v);
  // also neutralise spreadsheet formula injection
  const safe = /^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Whole ledger as CSV with a running balance per customer. UTF-8 BOM so Excel shows Devanagari/Tamil names. */
export function ledgerCsv(customers: Customer[], txs: Transaction[]): string {
  const name = new Map(customers.map((c) => [c.id, c] as const));
  const running = new Map<string, number>();
  const rows = [["date", "customer", "phone", "type", "amount_inr", "balance_after_inr", "due_date", "note", "source", "reversal_of", "id"]];
  for (const t of [...txs].sort((a, b) => a.at.localeCompare(b.at))) {
    const b = (running.get(t.customerId) ?? 0) + (t.type === "credit" ? t.amountPaise : -t.amountPaise);
    running.set(t.customerId, b);
    const c = name.get(t.customerId);
    rows.push([
      t.at, c?.name ?? t.customerId, c?.phone ?? "", t.reversalOf ? "reversal" : t.type, (t.amountPaise / 100).toFixed(2), (b / 100).toFixed(2),
      t.dueDate ?? "", t.note ?? t.transcript ?? "", t.source, t.reversalOf ?? "", t.id,
    ]);
  }
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}
