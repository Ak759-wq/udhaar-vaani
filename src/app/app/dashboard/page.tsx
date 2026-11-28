"use client";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, BellRing, IndianRupee, Mic, Sparkles, Users, Wallet } from "lucide-react";
import { useAppData, useHydrated, actions } from "@/lib/store";
import { dashboardStats, formatINR, balanceOf, LANGUAGES } from "@/lib/ledger";
import { Avatar, LangPill, PageTitle, Stat } from "@/components/ui";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export default function Dashboard() {
  const data = useAppData();
  const hydrated = useHydrated();
  const s = dashboardStats(data.customers, data.transactions);
  const recent = [...data.transactions].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
  const name = (id: string) => data.customers.find((c) => c.id === id)?.name ?? "—";
  const pendingClaims = data.claims.filter((c) => c.status === "pending");

  if (hydrated && data.customers.length === 0) {
    return (
      <div>
        <PageTitle hi="Aapka" accent="khata" en="Smart khata dashboard" />
        <div className="card mx-auto max-w-lg p-8 text-center">
          <p className="font-serif text-3xl text-forest">Khata abhi khaali hai</p>
          <p className="mt-2 text-muted">Pehla udhaar boliye, ya demo data se dekhiye ki sab kaise kaam karta hai.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/app" className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 text-ivory"><Mic className="h-4 w-4" /> Boliye · Speak</Link>
            <button onClick={() => actions.seedDemo()} className="flex min-h-12 items-center gap-2 rounded-full bg-mint px-5 text-forest"><Sparkles className="h-4 w-4" /> Load demo</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageTitle hi="Aapka" accent="khata" en={`${data.settings.shopName} · smart khata dashboard`}>
        <Link href="/app" className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 text-[15px] text-ivory shadow-[var(--shadow-card)]"><Mic className="h-4 w-4" /> Boliye · Speak</Link>
      </PageTitle>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Wallet} label="Kul baaki" en="Total outstanding" value={formatINR(s.totalOutstandingPaise)} testId="stat-outstanding" />
        <Stat icon={IndianRupee} label="Is mahine mila" en="Collected this month" value={formatINR(s.collectedThisMonthPaise)} tone="mint" testId="stat-collected" />
        <Stat icon={Users} label="Baaki wale grahak" en="Customers with dues" value={String(s.customersPending)} tone="mint" testId="stat-pending" />
        <Stat icon={BellRing} label="Yaad dilana hai" en="Need a reminder" value={String(s.needReminder.length)} tone="amber" testId="stat-reminders" />
      </div>

      {pendingClaims.length > 0 && (
        <div className="card mt-6 border-amber/50 bg-amber-soft/50 p-5">
          <h2 className="text-[15px] font-semibold uppercase tracking-[0.12em] text-ink">Payment claims to verify</h2>
          {pendingClaims.map((c) => (
            <div key={c.id} className="mt-2 flex items-center justify-between text-[16px]"><span>{name(c.customerId)} — claims {formatINR(c.amountPaise)}</span><Link href={`/app/customers/${c.customerId}`} className="text-forest underline">Verify</Link></div>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <section className="card p-5 md:p-6" aria-labelledby="recent">
          <h2 id="recent" className="font-serif text-[28px] text-forest">Haal ke len-den <span className="font-sans text-sm text-muted">· Recent transactions</span></h2>
          <ul className="mt-3 divide-y divide-forest/8">
            {recent.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-full ${t.type === "credit" ? "bg-amber-soft text-[#8a6410]" : "bg-mint text-forest"}`}>
                  {t.type === "credit" ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/app/customers/${t.customerId}`} className="text-[16px] font-medium text-ink hover:underline">{name(t.customerId)}</Link>
                  <div className="truncate text-[13px] text-muted">{t.type === "credit" ? "Udhaar" : t.source === "verified_claim" ? "Payment (verified claim)" : "Payment"} · {when(t.at)} {t.note ? `· ${t.note}` : t.transcript ? `· “${t.transcript}”` : ""}</div>
                </div>
                <div className={`text-right font-semibold tabular-nums ${t.type === "credit" ? "text-ink" : "text-leaf"}`}>{t.type === "credit" ? "+" : "−"}{formatINR(t.amountPaise)}</div>
              </li>
            ))}
            {recent.length === 0 && <li className="py-6 text-center text-muted">Abhi koi len-den nahi.</li>}
          </ul>
        </section>

        <section className="card p-5 md:p-6" aria-labelledby="remind">
          <h2 id="remind" className="font-serif text-[28px] text-forest">Yaad dilana hai <span className="font-sans text-sm text-muted">· Needs reminder</span></h2>
          <p className="text-[13px] text-muted">Baaki hai aur 7+ din se koi payment ya reminder nahi.</p>
          <ul className="mt-3 flex flex-col gap-2.5">
            {s.needReminder.map((r) => (
              <li key={r.customer.id} className="flex items-center gap-3 rounded-2xl bg-cream/70 p-3">
                <Avatar name={r.customer.name} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-ink">{r.customer.name}</div>
                  <div className="flex items-center gap-1.5 text-[13px] text-muted"><LangPill code={r.customer.language} label={LANGUAGES[r.customer.language].native} /> {r.daysSinceLastActivity} din</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold tabular-nums text-ink">{formatINR(r.balancePaise)}</div>
                  <Link href={`/app/customers/${r.customer.id}`} className="text-[13px] font-medium text-forest underline-offset-2 hover:underline">Reminder →</Link>
                </div>
              </li>
            ))}
            {s.needReminder.length === 0 && <li className="rounded-2xl bg-mint-2 p-4 text-center text-forest">Sab theek hai — abhi kisi ko yaad dilane ki zaroorat nahi. 🌿</li>}
          </ul>
          <h3 className="mt-6 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Sabse zyada baaki · Top balances</h3>
          <ul className="mt-2">
            {[...data.customers].map((c) => ({ c, b: balanceOf(data.transactions, c.id) })).filter((x) => x.b > 0).sort((a, b) => b.b - a.b).slice(0, 5).map(({ c, b }) => (
              <li key={c.id} className="flex justify-between py-1.5 text-[15px]"><Link href={`/app/customers/${c.id}`} className="hover:underline">{c.name}</Link><span className="tabular-nums">{formatINR(b)}</span></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
