"use client";
import Link from "next/link";
import { useState } from "react";
import { ChevronRight, Plus, Search, Users } from "lucide-react";
import { useAppData, useHydrated, actions } from "@/lib/store";
import { ageing, balanceOf, formatINR, LANGUAGES, rupeesToPaise, type LangCode } from "@/lib/ledger";
import { Avatar, Badge, EmptyState, LangPill, PageSkeleton, PageTitle } from "@/components/ui";
import { normName } from "@/lib/nlu/names";
import { useT } from "@/components/useT";
import { toast } from "@/components/toast";

const field = "mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[17px] text-ink focus:border-leaf";

export default function Customers() {
  const data = useAppData();
  const hydrated = useHydrated();
  const { t } = useT();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [limit, setLimit] = useState("");
  const [lang, setLang] = useState<LangCode>("hi");
  if (!hydrated) return <PageSkeleton />;
  const a = ageing(data.customers, data.transactions);
  const overdue = new Set(a.rows.filter((r) => r.overdue).map((r) => r.customer.id));
  const list = data.customers
    .filter((c) => !q || normName(c.name).includes(normName(q)))
    .map((c) => ({ c, bal: balanceOf(data.transactions, c.id) }))
    .sort((x, y) => Number(overdue.has(y.c.id)) - Number(overdue.has(x.c.id)) || y.bal - x.bal);

  return (
    <div>
      <PageTitle hi="Aapke" accent="grahak" sub={t("Baaki, hisaab aur pasand ki bhasha", "Balances, history and preferred language")}>
        <button onClick={() => setAdding((v) => !v)} className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 text-[15px] font-semibold text-ivory hover:bg-forest-2" data-testid="add-customer"><Plus className="h-4 w-4" /> {t("Naya grahak", "Add customer")}</button>
      </PageTitle>

      {adding && (
        <form
          className="card rise mb-5 grid gap-3 p-5 md:grid-cols-[1.3fr_1fr_1fr_0.8fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const lim = Number(limit);
            const c = actions.addCustomer({ name, phone: phone || undefined, language: lang, creditLimitPaise: lim > 0 ? rupeesToPaise(lim) : undefined });
            toast(t(`Naya grahak: ${c.name}`, `Added ${c.name}`));
            setName(""); setPhone(""); setLimit(""); setAdding(false);
          }}
        >
          <label className="text-[14px] font-semibold text-muted">{t("Naam", "Name")}<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Verma ji" className={field} /></label>
          <label className="text-[14px] font-semibold text-muted">WhatsApp<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="98765 43210" className={field} /></label>
          <label className="text-[14px] font-semibold text-muted">{t("Bhasha", "Language")}
            <select value={lang} onChange={(e) => setLang(e.target.value as LangCode)} className={field}>
              {Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v.native} · {v.label}</option>)}
            </select>
          </label>
          <label className="text-[14px] font-semibold text-muted">{t("Seema ₹", "Limit ₹")}<input value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="optional" className={field} /></label>
          <button className="min-h-12 self-end rounded-xl bg-forest px-5 font-semibold text-ivory">{t("Save", "Save")}</button>
        </form>
      )}

      <div className="relative mb-5">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
        <label htmlFor="q" className="sr-only">Search customers</label>
        <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Grahak dhoondhein", "Search customers")} className="min-h-14 w-full rounded-2xl border border-forest/12 bg-white py-3.5 pl-12 pr-4 text-[17px] shadow-[var(--shadow-card)] outline-none focus:border-leaf" />
      </div>

      <ul className="grid gap-3 md:grid-cols-2">
        {list.map(({ c, bal }) => (
          <li key={c.id}>
            <Link href={`/app/customers/${c.id}`} className="card flex min-h-20 items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-float)]" data-testid="customer-row">
              <Avatar name={c.name} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[18px] font-semibold text-ink">{c.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
                  <LangPill code={c.language} label={LANGUAGES[c.language].native} />
                  {overdue.has(c.id) && <Badge tone="rose">Overdue</Badge>}
                  {c.lastReminderAt ? <span>{t("Reminder bheja", "Reminded")}</span> : null}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className={`money text-[24px] leading-none ${bal > 0 ? "text-forest" : "text-leaf"}`}>{formatINR(Math.abs(bal))}</div>
                <div className="mt-1 text-[12.5px] font-medium text-muted">{bal > 0 ? t("baaki", "due") : bal < 0 ? "advance" : t("saaf", "clear")}</div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {list.length === 0 && (
        <div className="card">
          {data.customers.length === 0 ? (
            <EmptyState icon={Users} title={t("Koi grahak nahi", "No customers yet")} body={t("Mic par boliye “naya grahak Verma ji” — ya demo data load karein.", "Say “naya grahak Verma ji” on the mic, or load demo data.")}>
              <button onClick={() => actions.seedDemo()} className="flex min-h-12 items-center gap-2 rounded-full bg-mint px-5 font-semibold text-forest">{t("Demo data", "Load demo")}</button>
            </EmptyState>
          ) : (
            <EmptyState icon={Search} title={t("Is naam ka koi grahak nahi mila", "No customer by that name")} />
          )}
        </div>
      )}
    </div>
  );
}
