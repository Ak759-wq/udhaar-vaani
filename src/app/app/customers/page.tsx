"use client";
import Link from "next/link";
import { useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import { useAppData, actions } from "@/lib/store";
import { balanceOf, formatINR, LANGUAGES, type LangCode } from "@/lib/ledger";
import { Avatar, LangPill, PageTitle } from "@/components/ui";
import { normName } from "@/lib/nlu/names";

export default function Customers() {
  const data = useAppData();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [lang, setLang] = useState<LangCode>("hi");
  const list = data.customers
    .filter((c) => !q || normName(c.name).includes(normName(q)))
    .map((c) => ({ c, bal: balanceOf(data.transactions, c.id) }))
    .sort((a, b) => b.bal - a.bal);

  return (
    <div>
      <PageTitle hi="Aapke" accent="grahak" en="Customers · balances, history, preferred language">
        <button onClick={() => setAdding((v) => !v)} className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 text-[15px] text-ivory"><Plus className="h-4 w-4" /> Naya grahak · Add</button>
      </PageTitle>

      {adding && (
        <form
          className="card mb-5 grid gap-3 p-5 md:grid-cols-[1.4fr_1fr_1fr_auto]"
          onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; actions.addCustomer({ name, phone: phone || undefined, language: lang }); setName(""); setPhone(""); setAdding(false); }}
        >
          <label className="text-sm text-muted">Naam · Name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Verma ji" className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink" /></label>
          <label className="text-sm text-muted">WhatsApp number<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="98765 43210" className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink" /></label>
          <label className="text-sm text-muted">Bhasha · Language
            <select value={lang} onChange={(e) => setLang(e.target.value as LangCode)} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink">
              {Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v.native} · {v.label}</option>)}
            </select>
          </label>
          <button className="min-h-12 self-end rounded-xl bg-forest px-5 text-ivory">Save</button>
        </form>
      )}

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
        <label htmlFor="q" className="sr-only">Search customers</label>
        <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Grahak dhoondhein · Search" className="min-h-13 w-full rounded-2xl border border-forest/12 bg-white py-3.5 pl-12 pr-4 text-[16px] shadow-[var(--shadow-card)] outline-none" />
      </div>

      <ul className="grid gap-3 md:grid-cols-2">
        {list.map(({ c, bal }) => (
          <li key={c.id}>
            <Link href={`/app/customers/${c.id}`} className="card flex min-h-20 items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-float)]" data-testid="customer-row">
              <Avatar name={c.name} />
              <div className="min-w-0 flex-1">
                <div className="text-[18px] font-medium text-ink">{c.name}</div>
                <div className="mt-0.5 flex items-center gap-2 text-[13px] text-muted"><LangPill code={c.language} label={LANGUAGES[c.language].native} />{c.lastReminderAt ? "Reminder bheja" : ""}</div>
              </div>
              <div className="text-right">
                <div className={`font-serif text-[28px] leading-none ${bal > 0 ? "text-forest" : "text-leaf"}`}>{formatINR(Math.abs(bal))}</div>
                <div className="text-[12px] text-muted">{bal > 0 ? "baaki · due" : bal < 0 ? "advance" : "saaf · clear"}</div>
              </div>
              <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {list.length === 0 && (
        <div className="card p-8 text-center text-muted">
          {data.customers.length === 0 ? <>Koi grahak nahi. <button onClick={() => actions.seedDemo()} className="text-forest underline">Demo data load karein</button> ya mic par naam boliye.</> : "Is naam ka koi grahak nahi mila."}
        </div>
      )}
    </div>
  );
}
