"use client";
import Link from "next/link";
import { AlarmClock, ArrowDownLeft, ArrowRight, ArrowUpRight, BellRing, CalendarClock, Download, IndianRupee, Mic, NotebookPen, Send, Sparkles, Undo2, Wallet } from "lucide-react";
import { useAppData, useHydrated, actions } from "@/lib/store";
import { ageing, dailySummary, dashboardStats, formatINR, isReversed, LANGUAGES } from "@/lib/ledger";
import { ledgerCsv } from "@/lib/statement";
import { dueLabel } from "@/lib/nlu/dates";
import { Avatar, Badge, EmptyState, LangPill, Money, PageSkeleton, PageTitle, Stat } from "@/components/ui";
import { useT } from "@/components/useT";
import { toast } from "@/components/toast";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function AgeingChart({ totals, t }: { totals: { d0_7: number; d8_30: number; d30p: number }; t: (hi: string, en: string, short?: boolean) => string }) {
  const bars = [
    { k: "0-7", label: t("0–7 din", "0–7 days", true), v: totals.d0_7, fill: "#8fbf98" },
    { k: "8-30", label: t("8–30 din", "8–30 days", true), v: totals.d8_30, fill: "#d9a521" },
    { k: "30+", label: t("30+ din", "30+ days", true), v: totals.d30p, fill: "#a83f33" },
  ];
  const max = Math.max(1, ...bars.map((b) => b.v));
  return (
    <figure aria-label={bars.map((b) => `${b.label}: ${formatINR(b.v)}`).join(", ")} data-testid="ageing-chart">
      <div className="grid grid-cols-3 items-end gap-4 border-b border-forest/15 px-1">
        {bars.map((b, i) => {
          const h = b.v > 0 ? Math.max(6, (b.v / max) * 100) : 2;
          return (
            <div key={b.k} className="flex flex-col items-center">
              <div className="money mb-1.5 text-[16px] text-ink">{formatINR(b.v)}</div>
              <svg viewBox="0 0 60 100" preserveAspectRatio="none" className="h-36 w-full max-w-[84px]" aria-hidden>
                <rect className="grow-y" style={{ animationDelay: `${i * 0.08}s` }} x="0" y={100 - h} width="60" height={h} rx="6" fill={b.fill} opacity={b.v ? 1 : 0.35} />
              </svg>
            </div>
          );
        })}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-4 text-center text-[14px] font-semibold text-muted">
        {bars.map((b) => <div key={b.k}>{b.label}</div>)}
      </div>
    </figure>
  );
}

export default function Dashboard() {
  const data = useAppData();
  const hydrated = useHydrated();
  const { t } = useT();
  if (!hydrated) return <PageSkeleton />;

  const s = dashboardStats(data.customers, data.transactions);
  const a = ageing(data.customers, data.transactions);
  const today = dailySummary(data.customers, data.transactions);
  const recent = [...data.transactions].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 8);
  const cust = (id: string) => data.customers.find((c) => c.id === id);
  const pendingClaims = data.claims.filter((c) => c.status === "pending");
  const dueOf = (id: string) => a.rows.find((r) => r.customer.id === id);

  function exportCsv() {
    const blob = new Blob([ledgerCsv(data.customers, data.transactions)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = `udhaar-khata-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(el);
    el.click();
    el.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(t("CSV download ho gaya", "CSV downloaded"));
  }

  if (data.customers.length === 0) {
    return (
      <div>
        <PageTitle hi="Aapka" accent="khata" sub={t("Smart khata dashboard", "Smart khata dashboard")} />
        <div className="card mx-auto max-w-lg">
          <EmptyState icon={NotebookPen} title={t("Khata abhi khaali hai", "Your khata is empty")} body={t("Pehla udhaar boliye, ya demo data se dekhiye ki sab kaise kaam karta hai.", "Speak your first entry, or load demo data to look around.")}>
            <Link href="/app" className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 font-semibold text-ivory"><Mic className="h-4 w-4" /> {t("Boliye", "Speak")}</Link>
            <button onClick={() => actions.seedDemo()} className="flex min-h-12 items-center gap-2 rounded-full bg-mint px-5 font-semibold text-forest"><Sparkles className="h-4 w-4" /> {t("Demo data", "Load demo")}</button>
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageTitle hi="Aapka" accent="khata" sub={`${data.settings.shopName} · ${t("aapka poora hisaab", "smart khata dashboard", true)}`}>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportCsv} className="flex min-h-12 items-center gap-2 rounded-full border border-forest/15 bg-paper px-5 text-[15px] font-semibold text-forest hover:bg-mint-2" data-testid="export-csv"><Download className="h-4 w-4" /> CSV</button>
          <Link href="/app" className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 text-[15px] font-semibold text-ivory shadow-[var(--shadow-card)] hover:bg-forest-2"><Mic className="h-4 w-4" /> {t("Boliye", "Speak")}</Link>
        </div>
      </PageTitle>

      {/* today strip */}
      <Link href="/app?summary=1" className="card rise mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 p-4 transition hover:shadow-[var(--shadow-float)] md:px-6" data-testid="today-strip">
        <span className="flex items-center gap-2 font-serif text-[22px] text-forest"><AlarmClock className="h-5 w-5 text-leaf" /> {t("Aaj ka hisaab", "Today")}</span>
        <span className="flex items-center gap-1.5 text-[15px] text-muted"><ArrowUpRight className="h-4 w-4 text-amber-ink" /> {t("Udhaar", "Credit")} <Money paise={today.givenTodayPaise} className="text-[18px] text-ink" /></span>
        <span className="flex items-center gap-1.5 text-[15px] text-muted"><ArrowDownLeft className="h-4 w-4 text-leaf" /> {t("Mila", "Collected")} <Money paise={today.collectedTodayPaise} className="text-[18px] text-forest" /></span>
        <span className="ml-auto flex items-center gap-1 text-[15px] font-semibold text-forest">{t("Bolkar suniye", "Hear it")} <ArrowRight className="h-4 w-4" /></span>
      </Link>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Wallet} label={t("Kul baaki", "Total outstanding")} value={formatINR(s.totalOutstandingPaise)} hint={t(`${s.customersPending} grahak`, `${s.customersPending} customers`, true)} testId="stat-outstanding" />
        <Stat icon={IndianRupee} label={t("Is mahine mila", "Collected this month")} value={formatINR(s.collectedThisMonthPaise)} tone="mint" hint={`${t("Udhaar diya", "Credit given", true)} ${formatINR(s.creditThisMonthPaise)}`} testId="stat-collected" />
        <Stat icon={CalendarClock} label={t("Overdue", "Overdue")} value={formatINR(a.overduePaise)} tone="rose" hint={t(`${a.overdueCount} grahak · samay nikal gaya`, `${a.overdueCount} customers past due`, true)} testId="stat-overdue" />
        <Stat icon={BellRing} label={t("Yaad dilana hai", "Need a reminder")} value={String(s.needReminder.length)} tone="amber" hint={t("overdue pehle", "overdue first", true)} testId="stat-reminders" />
      </div>

      {pendingClaims.length > 0 && (
        <div className="card mt-5 border-amber/50 bg-amber-soft/50 p-5">
          <h2 className="kicker text-amber-ink">{t("Payment claims verify karein", "Payment claims to verify")}</h2>
          {pendingClaims.map((c) => (
            <div key={c.id} className="mt-2 flex items-center justify-between gap-3 text-[16px]"><span>{cust(c.customerId)?.name} — claims <b className="money">{formatINR(c.amountPaise)}</b></span><Link href={`/app/customers/${c.customerId}`} className="font-semibold text-forest underline">Verify</Link></div>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <section className="card p-5 md:p-6" aria-labelledby="ageing">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="ageing" className="font-serif text-[26px] text-forest">{t("Udhaar kitna purana", "Udhaar ageing", true)}</h2>
            <span className="text-[13.5px] text-muted">{t("bina chuka udhaar", "unpaid credit", true)}</span>
          </div>
          <div className="mt-5"><AgeingChart totals={a.totals} t={t} /></div>
          <p className="mt-4 text-[13.5px] text-muted">{t("Payment sabse purane udhaar mein pehle judta hai (FIFO). Bina tareekh ke udhaar 30 din baad overdue.", "Payments settle the oldest credit first (FIFO). Credit without a due date is overdue after 30 days.", true)}</p>
        </section>

        <section className="card p-5 md:p-6" aria-labelledby="remind">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="remind" className="font-serif text-[26px] text-forest">{t("Reminder bhejna chahiye", "Needs a reminder", true)}</h2>
            {s.needReminder.length > 0 && (
              <Link href="/app?bulk=1" className="flex min-h-11 items-center gap-2 rounded-full bg-forest px-4 text-[14.5px] font-semibold text-ivory hover:bg-forest-2" data-testid="bulk-link"><Send className="h-4 w-4" /> {t("Sabko bhejo", "Remind all")}</Link>
            )}
          </div>
          <ul className="mt-4 flex flex-col gap-2.5" data-testid="overdue-list">
            {s.needReminder.map((r) => {
              const row = dueOf(r.customer.id);
              return (
                <li key={r.customer.id} className="flex items-center gap-3 rounded-2xl bg-cream/70 p-3">
                  <Avatar name={r.customer.name} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">{r.customer.name} {r.overdue && <Badge tone="rose" testId="overdue-badge">Overdue</Badge>}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted">
                      <LangPill code={r.customer.language} label={LANGUAGES[r.customer.language].native} />
                      {row?.nextDue ? <span>{t("due", "due")} {dueLabel(row.nextDue)}</span> : <span>{row?.oldestDays ?? r.daysSinceLastActivity} {t("din purana", "days old", true)}</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <Money paise={r.balancePaise} className="text-[17px] text-ink" />
                    <Link href={`/app?remind=${r.customer.id}`} className="block text-[14px] font-semibold text-forest underline-offset-2 hover:underline">{t("Reminder", "Remind", true)} →</Link>
                  </div>
                </li>
              );
            })}
            {s.needReminder.length === 0 && <li className="rounded-2xl bg-mint-2 p-4 text-center font-medium text-forest">{t("Sab theek hai — abhi kisi ko yaad dilane ki zaroorat nahi.", "All good — nobody needs a reminder right now.")}</li>}
          </ul>
        </section>
      </div>

      <section className="card mt-6 p-5 md:p-6" aria-labelledby="recent">
        <h2 id="recent" className="font-serif text-[26px] text-forest">{t("Haal ke len-den", "Recent transactions", true)}</h2>
        <ul className="mt-3 divide-y divide-forest/8">
          {recent.map((tx) => (
            <li key={tx.id} className="flex items-center gap-3 py-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tx.reversalOf ? "bg-rose-soft text-rose" : tx.type === "credit" ? "bg-amber-soft text-amber-ink" : "bg-mint text-forest"}`}>
                {tx.reversalOf ? <Undo2 className="h-5 w-5" /> : tx.type === "credit" ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <Link href={`/app/customers/${tx.customerId}`} className="text-[16px] font-semibold text-ink hover:underline">{cust(tx.customerId)?.name ?? "—"}</Link>
                <div className="truncate text-[13.5px] text-muted">
                  {tx.reversalOf ? t("Galti sudhaari (undo)", "Reversal (undo)") : tx.type === "credit" ? "Udhaar" : tx.source === "verified_claim" ? t("Payment (verified claim)", "Payment (verified claim)") : "Payment"} · {when(tx.at)}
                  {tx.dueDate ? ` · due ${dueLabel(tx.dueDate)}` : ""}{tx.note && !tx.reversalOf ? ` · ${tx.note}` : tx.transcript ? ` · “${tx.transcript}”` : ""}
                </div>
              </div>
              <div className={`text-right ${isReversed(data.transactions, tx.id) ? "line-through opacity-50" : ""}`}>
                <Money paise={tx.amountPaise} sign={tx.type === "credit" ? "+" : "−"} className={`text-[16.5px] ${tx.type === "credit" ? "text-ink" : "text-leaf"}`} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
