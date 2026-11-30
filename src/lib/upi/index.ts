/** UPI "collect" helpers: a standard upi://pay deep link any UPI app (GPay, PhonePe, Paytm, BHIM) understands. */
import type { LangCode } from "../ledger";

export const UPI_ID_RE = /^[a-zA-Z0-9.\-_]{1,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

export function isValidUpiId(id: string | undefined | null): boolean {
  return !!id && UPI_ID_RE.test(id.trim());
}

/** upi://pay?pa=..&pn=..&am=..&cu=INR&tn=Udhaar — amount in integer paise, written as rupees with 2 decimals. */
export function upiLink(opts: { upiId: string; payeeName: string; amountPaise?: number; note?: string }): string {
  if (!isValidUpiId(opts.upiId)) throw new Error("Invalid UPI ID");
  const parts = [`pa=${opts.upiId.trim()}`, `pn=${encodeURIComponent(opts.payeeName.trim() || "Kirana")}`];
  if (opts.amountPaise && opts.amountPaise > 0) {
    if (!Number.isInteger(opts.amountPaise)) throw new Error("Amount must be integer paise");
    parts.push(`am=${Math.floor(opts.amountPaise / 100)}.${String(opts.amountPaise % 100).padStart(2, "0")}`);
  }
  parts.push("cu=INR", `tn=${encodeURIComponent(opts.note ?? "Udhaar")}`);
  return `upi://pay?${parts.join("&")}`;
}

const LEAD: Record<LangCode, string> = {
  hi: "UPI se turant bhejein:",
  bho: "UPI se turant bhej dihin:",
  mr: "UPI ने लगेच भरा:",
  ta: "UPI மூலம் உடனே செலுத்த:",
  en: "Pay instantly by UPI:",
};

/** Line appended to reminders/statements when the shopkeeper has saved a UPI ID. */
export function upiFooter(lang: LangCode, link: string): string {
  return `${LEAD[lang] ?? LEAD.hi} ${link}`;
}
