"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, BellRing, FileText, MessageCircle, Mic, Printer, ShieldCheck, Undo2, UserRound, UserX } from "lucide-react";
import { useAppData, useHydrated, actions } from "@/lib/store";
import { ageing, balanceOf, formatINR, isReversed, lastUndoable, LANGUAGES, rupeesToPaise, type LangCode } from "@/lib/ledger";
import { dueLabel } from "@/lib/nlu/dates";
import { Avatar, Badge, EmptyState, Money, PageSkeleton } from "@/components/ui";
import { UpiQr } from "@/components/UpiQr";
import { useT } from "@/components/useT";
import { toast } from "@/components/toast";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const field = "mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[17px] text-ink focus:border-leaf";

export default function CustomerProfile() {
  const { id } = useParams<{ id: string }>();
  const data = useAppData();
  const hydrated = useHydrated();
  const { t } = useT();
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"credit" | "payment">("credit");
  const [due, setDue] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [undoAsk, setUndoAsk] = useState(false);

  if (!hydrated) return <PageSkeleton />;
  const c = data.customers.find((x) => x.id === id);
  if (!c)
    return (
      <div className="card mx-auto max-w-lg">
        <EmptyState icon={UserX} title={t("Grahak nahi mila", "Customer not found")}>
          <Link href="/app/customers" className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 font-semibold text-ivory"><ArrowLeft className="h-4 w-4" /> {t("Wapas", "Back")}</Link>
        </EmptyState>
      </div>
    );

  const txs = data.transactions.filter((t) => t.customerId === c.id).sort((a, b) => b.at.localeCompare(a.at));
  const bal = balanceOf(data.transactions, c.id);
  const credits = txs.filter((t) => t.type === "credit").reduce((s, t) => s + t.amountPaise, 0);
  const payments = txs.filter((t) => t.type === "payment").reduce((s, t) => s + t.amountPaise, 0);
  const claims = data.claims.filter((k) => k.customerId === c.id).sort((a, b) => b.at.localeCompare(a.at));
  const deliveries = data.deliveries.filter((d) => d.customerId === c.id);
  const amtPaise = Number(amount) > 0 ? rupeesToPaise(Number(amount)) : 0;
  const row = ageing([c], data.transactions).rows[0];
  const undoable = lastUndoable(txs);
  const overLimit = kind === "credit" && !!c.creditLimitPaise && bal + amtPaise > c.creditLimitPaise;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/app/customers" className="mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-[15px] font-semibold text-muted hover:text-forest"><ArrowLeft className="h-4 w-4" /> {t("Sab grahak", "All customers")}</Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section className="flex min-w-0 flex-col gap-4">
          <div className="card p-6">
            <div className="flex items-center gap-4">
              <Avatar name={c.name} size={60} />
              <div className="min-w-0">
                <h1 className="font-serif text-[38px] leading-[1.05] text-forest" data-testid="profile-name">{c.name}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[14px] text-muted">
                  {t("Grahak since", "Customer since", true)} {new Date(c.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                  {row?.overdue && <Badge tone="rose" testId="profile-overdue">Overdue</Badge>}
                  {row?.nextDue && !row.overdue && <Badge tone="amber">due {dueLabel(row.nextDue)}</Badge>}
                  {row?.overLimit && <Badge tone="amber">{t("Seema se zyada", "Over limit")}</Badge>}
                </p>
              </div>
            </div>
            <div className="mt-6 rounded-[22px] bg-forest p-5 text-ivory">
              <div className="text-[15px] text-mint/85">{bal >= 0 ? t("Baaki", "Balance due") : t("Advance jama", "Advance")}</div>
              <div className="money text-[54px] leading-none" data-testid="profile-balance">{formatINR(Math.abs(bal))}</div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-mint/85"><span>{t("Kul udhaar", "Total credit")} <b className="money text-ivory">{formatINR(credits)}</b></span><span>{t("Kul jama", "Total paid")} <b className="money text-ivory">{formatINR(payments)}</b></span></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link href={`/app?remind=${c.id}`} className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl text-[16px] font-bold ${bal > 0 ? "bg-forest text-ivory hover:bg-forest-2" : "pointer-events-none bg-sand text-muted"}`} data-testid="profile-remind" aria-disabled={bal <= 0}><BellRing className="h-5 w-5" /> {t("Yaad dilao", "Remind", true)}</Link>
              <Link href={`/app?reply=${c.id}`} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-soft text-[16px] font-bold text-ink ring-1 ring-amber/40" data-testid="profile-reply"><UserRound className="h-5 w-5" /> {t("Grahak ka jawab", "Customer reply", true)}</Link>
              <Link href={`/app?statement=${c.id}`} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-forest/15 text-[15px] font-bold text-forest hover:bg-mint-2" data-testid="profile-statement"><FileText className="h-5 w-5" /> {t("Statement bhejo", "Share statement", true)}</Link>
              <Link href={`/app/customers/${c.id}/statement`} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-forest/15 text-[15px] font-bold text-forest hover:bg-mint-2" data-testid="profile-print"><Printer className="h-5 w-5" /> Print / PDF</Link>
            </div>
          </div>

          {bal > 0 && <UpiQr upiId={data.settings.upiId} shopName={data.settings.shopName} amountPaise={bal} t={t} />}

          <div className="card grid gap-4 p-5 sm:grid-cols-2">
            <label className="text-[14px] font-semibold text-muted">{t("Pasand ki bhasha", "Preferred language")}
              <select value={c.language} onChange={(e) => { actions.updateCustomer(c.id, { language: e.target.value as LangCode }); toast(t("Bhasha badli", "Language updated")); }} className={field} data-testid="profile-language">
                {Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v.native} · {v.label}</option>)}
              </select>
            </label>
            <label className="text-[14px] font-semibold text-muted">WhatsApp number
              <input defaultValue={c.phone ?? ""} onBlur={(e) => actions.updateCustomer(c.id, { phone: e.target.value.trim() || undefined })} inputMode="tel" placeholder="98765 43210" className={`money ${field}`} data-testid="profile-phone" />
            </label>
            <label className="text-[14px] font-semibold text-muted sm:col-span-2">{t("Udhaar seema (optional)", "Credit limit (optional)")}
              <input defaultValue={c.creditLimitPaise ? String(c.creditLimitPaise / 100) : ""} onBlur={(e) => { const v = Number(e.target.value.replace(/[^\d.]/g, "")); actions.updateCustomer(c.id, { creditLimitPaise: v > 0 ? rupeesToPaise(v) : undefined }); }} inputMode="decimal" placeholder="₹ e.g. 3000" className={`money ${field}`} data-testid="profile-limit" />
              <span className="mt-1 block text-[13px] font-normal">{t("Is se zyada udhaar par confirm ke waqt chetavni.", "You'll get a warning when confirming credit above this.", true)}</span>
            </label>
          </div>

          <form className="card p-5" onSubmit={(e) => {
            e.preventDefault();
            if (!amtPaise) return;
            if (!confirming) return setConfirming(true);
            actions.addTransaction({ customerId: c.id, type: kind, amountPaise: amtPaise, source: "typed", ...(kind === "credit" && due ? { dueDate: due } : {}) });
            toast(t(`${formatINR(amtPaise)} save ho gaya`, `${formatINR(amtPaise)} saved`));
            setAmount(""); setDue(""); setConfirming(false);
          }}>
            <div className="text-[16px] font-semibold text-ink">{t("Haath se entry", "Manual entry")} <span className="text-[14px] font-normal text-muted">({t("mic aasaan hai", "the mic is easier", true)}: <Link href="/app" className="inline-flex items-center gap-1 text-forest underline"><Mic className="h-3.5 w-3.5" />{t("Bolo", "Speak")}</Link>)</span></div>
            <div className="mt-3 flex gap-2">
              {(["credit", "payment"] as const).map((k) => (
                <button type="button" key={k} onClick={() => { setKind(k); setConfirming(false); }} className={`min-h-12 flex-1 rounded-xl text-[15px] font-semibold ${kind === k ? "bg-forest text-ivory" : "border border-forest/15 bg-white"}`}>{k === "credit" ? t("Udhaar", "Credit") : t("Jama", "Payment")}</button>
              ))}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
              <label htmlFor="amt" className="sr-only">Amount in rupees</label>
              <input id="amt" value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.]/g, "")); setConfirming(false); }} inputMode="decimal" placeholder="₹ amount" className="money min-h-12 min-w-0 rounded-xl border border-forest/15 bg-white px-3 text-[19px]" />
              {kind === "credit" && (
                <label className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-forest/15 bg-white px-3 text-[14px] font-semibold text-muted">{t("Kab tak", "Due", true)}
                  <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="bg-transparent text-[15px] text-ink outline-none" aria-label="Due date" />
                </label>
              )}
            </div>
            <div className="mt-2 flex">
              <button className={`min-h-12 flex-1 rounded-xl px-5 text-[16px] font-bold ${confirming ? "bg-amber text-ink" : "bg-forest text-ivory"}`}>{confirming ? `${t("Pakka?", "Sure?")} ${formatINR(amtPaise)}` : t("Jodo", "Add")}</button>
            </div>
            {confirming && overLimit && <p className="mt-2 text-[14px] font-medium text-amber-ink">{t("Dhyan dein: udhaar seema se zyada ho jayega.", "Heads up: this goes over the credit limit.")}</p>}
          </form>
        </section>

        <section className="flex min-w-0 flex-col gap-4">
          <div className="card p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-[26px] text-forest">{t("Hisaab", "History")}</h2>
              {undoable && !undoAsk && <button onClick={() => setUndoAsk(true)} className="flex min-h-10 items-center gap-1.5 rounded-full border border-forest/15 px-3.5 text-[14px] font-semibold text-ink hover:bg-cream" data-testid="profile-undo"><Undo2 className="h-4 w-4" /> {t("Pichhli entry cancel", "Undo last")}</button>}
            </div>
            {undoAsk && undoable && (
              <div className="mt-3 rounded-2xl border border-rose/30 bg-rose-soft/60 p-3 text-[15px]">
                {t("Cancel karein", "Undo")}: <b>{undoable.type === "credit" ? "Udhaar" : "Jama"} <span className="money">{formatINR(undoable.amountPaise)}</span></b> ({when(undoable.at)})? {t("Ek ulti entry judegi.", "A reversal entry will be added.")}
                <div className="mt-2 flex gap-2">
                  <button onClick={() => { actions.reverseTransaction(undoable.id); setUndoAsk(false); toast(t("Entry cancel — reversal joda", "Undone — reversal added"), "info"); }} className="min-h-11 rounded-full bg-forest px-4 font-semibold text-ivory" data-testid="profile-undo-yes">{t("Haan", "Yes")}</button>
                  <button onClick={() => setUndoAsk(false)} className="min-h-11 rounded-full border border-forest/20 px-4 font-semibold">{t("Nahi", "No")}</button>
                </div>
              </div>
            )}
            <ul className="mt-2 divide-y divide-forest/8" data-testid="profile-history">
              {txs.map((tx) => {
                const rev = isReversed(data.transactions, tx.id);
                return (
                  <li key={tx.id} className="flex items-center gap-3 py-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tx.reversalOf ? "bg-rose-soft text-rose" : tx.type === "credit" ? "bg-amber-soft text-amber-ink" : "bg-mint text-forest"}`}>{tx.reversalOf ? <Undo2 className="h-5 w-5" /> : tx.type === "credit" ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[16px] font-medium text-ink">
                        {tx.reversalOf ? t("Galti sudhaari", "Reversal") : tx.type === "credit" ? t("Udhaar diya", "Credit given") : t("Payment mila", "Payment received")}
                        {tx.source === "verified_claim" && <Badge tone="mint"><ShieldCheck className="h-3 w-3" /> verified claim</Badge>}
                        {tx.source === "voice" && <Badge tone="cream">voice</Badge>}
                        {rev && <Badge tone="rose">{t("cancel", "undone")}</Badge>}
                        {tx.dueDate && !rev && <Badge tone="amber">due {dueLabel(tx.dueDate)}</Badge>}
                      </div>
                      <div className="truncate text-[13.5px] text-muted">{when(tx.at)} {tx.note && !tx.reversalOf ? `· ${tx.note}` : tx.transcript ? `· “${tx.transcript}”` : ""}</div>
                    </div>
                    <Money paise={tx.amountPaise} sign={tx.type === "credit" ? "+" : "−"} className={`text-[16.5px] ${rev ? "line-through opacity-50" : ""} ${tx.type === "credit" ? "text-ink" : "text-leaf"}`} />
                  </li>
                );
              })}
              {txs.length === 0 && <li className="py-6 text-center text-muted">{t("Abhi koi entry nahi.", "No entries yet.")}</li>}
            </ul>
          </div>

          {(claims.length > 0 || deliveries.length > 0) && (
            <div className="card p-5 md:p-6">
              <h2 className="font-serif text-[24px] text-forest">{t("Reminders aur claims", "Reminders & claims", true)}</h2>
              <ul className="mt-2 flex flex-col gap-2">
                {claims.map((k) => (
                  <li key={k.id} className="rounded-xl bg-cream/70 p-3 text-[14.5px]">
                    <b>Claim <span className="money">{formatINR(k.amountPaise)}</span></b> · <span className={k.status === "pending" ? "text-amber-ink" : k.status === "verified" ? "text-leaf" : "text-rose"}>{k.status}</span> · {when(k.at)}
                    <div className="text-muted">“{k.transcript}”</div>
                  </li>
                ))}
                {deliveries.map((d) => (
                  <li key={d.id} className="rounded-xl bg-mint-2 p-3 text-[14.5px]">
                    <div className="flex items-center gap-1.5 font-semibold text-forest"><MessageCircle className="h-4 w-4" /> {d.label}</div>
                    <div className="text-muted">{when(d.at)} · {LANGUAGES[d.language as LangCode]?.label ?? d.language}</div>
                    <div className="mt-1 line-clamp-2 break-words text-ink/80">{d.text}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
