"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, BellRing, MessageCircle, Mic, ShieldCheck, UserRound } from "lucide-react";
import { useAppData, useHydrated, actions } from "@/lib/store";
import { balanceOf, formatINR, LANGUAGES, rupeesToPaise, type LangCode } from "@/lib/ledger";
import { Avatar } from "@/components/ui";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function CustomerProfile() {
  const { id } = useParams<{ id: string }>();
  const data = useAppData();
  const hydrated = useHydrated();
  const c = data.customers.find((x) => x.id === id);
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"credit" | "payment">("credit");
  const [confirming, setConfirming] = useState(false);

  if (!hydrated) return null;
  if (!c) return <div className="card p-8 text-center">Grahak nahi mila. <Link href="/app/customers" className="text-forest underline">Wapas</Link></div>;

  const txs = data.transactions.filter((t) => t.customerId === c.id).sort((a, b) => b.at.localeCompare(a.at));
  const bal = balanceOf(data.transactions, c.id);
  const credits = txs.filter((t) => t.type === "credit").reduce((s, t) => s + t.amountPaise, 0);
  const payments = txs.filter((t) => t.type === "payment").reduce((s, t) => s + t.amountPaise, 0);
  const claims = data.claims.filter((k) => k.customerId === c.id).sort((a, b) => b.at.localeCompare(a.at));
  const deliveries = data.deliveries.filter((d) => d.customerId === c.id);
  const amtPaise = Number(amount) > 0 ? rupeesToPaise(Number(amount)) : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/app/customers" className="mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-[15px] text-muted hover:text-forest"><ArrowLeft className="h-4 w-4" /> Sab grahak · All customers</Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section className="flex flex-col gap-4">
          <div className="card p-6">
            <div className="flex items-center gap-4">
              <Avatar name={c.name} size={60} />
              <div>
                <h1 className="font-serif text-[40px] leading-none text-forest" data-testid="profile-name">{c.name}</h1>
                <p className="mt-1 text-[14px] text-muted">Grahak since {new Date(c.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</p>
              </div>
            </div>
            <div className="mt-6 rounded-[20px] bg-forest p-5 text-ivory">
              <div className="text-[14px] text-mint/80">{bal >= 0 ? "Baaki · Balance due" : "Advance jama"}</div>
              <div className="font-serif text-[56px] leading-none" data-testid="profile-balance">{formatINR(Math.abs(bal))}</div>
              <div className="mt-3 flex gap-5 text-[13px] text-mint/80"><span>Kul udhaar {formatINR(credits)}</span><span>Kul jama {formatINR(payments)}</span></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link href={`/app?remind=${c.id}`} className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold ${bal > 0 ? "bg-forest text-ivory hover:bg-forest-2" : "pointer-events-none bg-sand text-muted"}`} data-testid="profile-remind" aria-disabled={bal <= 0}><BellRing className="h-5 w-5" /> Yaad dilao</Link>
              <Link href={`/app?reply=${c.id}`} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-soft text-[16px] font-semibold text-ink ring-1 ring-amber/40" data-testid="profile-reply"><UserRound className="h-5 w-5" /> Grahak ka jawab</Link>
            </div>
          </div>

          <div className="card grid gap-4 p-5 sm:grid-cols-2">
            <label className="text-sm text-muted">Pasand ki bhasha · Preferred language
              <select value={c.language} onChange={(e) => actions.updateCustomer(c.id, { language: e.target.value as LangCode })} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink" data-testid="profile-language">
                {Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v.native} · {v.label}</option>)}
              </select>
            </label>
            <label className="text-sm text-muted">WhatsApp number
              <input defaultValue={c.phone ?? ""} onBlur={(e) => actions.updateCustomer(c.id, { phone: e.target.value.trim() || undefined })} inputMode="tel" placeholder="98765 43210" className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink" />
            </label>
          </div>

          <form className="card p-5" onSubmit={(e) => { e.preventDefault(); if (!amtPaise) return; if (!confirming) return setConfirming(true); actions.addTransaction({ customerId: c.id, type: kind, amountPaise: amtPaise, source: "typed" }); setAmount(""); setConfirming(false); }}>
            <div className="text-[15px] font-medium text-ink">Haath se entry · Manual entry <span className="text-sm font-normal text-muted">(mic is easier: <Link href="/app" className="inline-flex items-center gap-1 text-forest underline"><Mic className="h-3.5 w-3.5" />Bolo</Link>)</span></div>
            <div className="mt-3 flex gap-2">
              {(["credit", "payment"] as const).map((k) => (
                <button type="button" key={k} onClick={() => { setKind(k); setConfirming(false); }} className={`min-h-11 flex-1 rounded-xl text-[15px] ${kind === k ? "bg-forest text-ivory" : "border border-forest/15 bg-white"}`}>{k === "credit" ? "Udhaar · Credit" : "Jama · Payment"}</button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <label htmlFor="amt" className="sr-only">Amount in rupees</label>
              <input id="amt" value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.]/g, "")); setConfirming(false); }} inputMode="decimal" placeholder="₹ amount" className="min-h-12 flex-1 rounded-xl border border-forest/15 bg-white px-3 text-[18px]" />
              <button className={`min-h-12 rounded-xl px-5 text-[15px] font-semibold ${confirming ? "bg-amber text-ink" : "bg-forest text-ivory"}`}>{confirming ? `Pakka? ${formatINR(amtPaise)}` : "Add"}</button>
            </div>
          </form>
        </section>

        <section className="flex flex-col gap-4">
          <div className="card p-5 md:p-6">
            <h2 className="font-serif text-[28px] text-forest">Hisaab <span className="font-sans text-sm text-muted">· History</span></h2>
            <ul className="mt-2 divide-y divide-forest/8" data-testid="profile-history">
              {txs.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-full ${t.type === "credit" ? "bg-amber-soft text-[#8a6410]" : "bg-mint text-forest"}`}>{t.type === "credit" ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15.5px] text-ink">{t.type === "credit" ? "Udhaar diya" : "Payment mila"} {t.source === "verified_claim" && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-[11.5px] text-forest"><ShieldCheck className="h-3 w-3" /> verified claim</span>} {t.source === "voice" && <span className="ml-1 rounded-full bg-cream px-2 py-0.5 text-[11.5px] text-muted">voice</span>}</div>
                    <div className="truncate text-[13px] text-muted">{when(t.at)} {t.note ? `· ${t.note}` : t.transcript ? `· “${t.transcript}”` : ""}</div>
                  </div>
                  <div className={`font-semibold tabular-nums ${t.type === "credit" ? "text-ink" : "text-leaf"}`}>{t.type === "credit" ? "+" : "−"}{formatINR(t.amountPaise)}</div>
                </li>
              ))}
              {txs.length === 0 && <li className="py-6 text-center text-muted">Abhi koi entry nahi.</li>}
            </ul>
          </div>

          {(claims.length > 0 || deliveries.length > 0) && (
            <div className="card p-5 md:p-6">
              <h2 className="font-serif text-[24px] text-forest">Reminders &amp; claims</h2>
              <ul className="mt-2 flex flex-col gap-2">
                {claims.map((k) => (
                  <li key={k.id} className="rounded-xl bg-cream/70 p-3 text-[14px]">
                    <b>Claim {formatINR(k.amountPaise)}</b> · <span className={k.status === "pending" ? "text-[#8a6410]" : k.status === "verified" ? "text-leaf" : "text-rose"}>{k.status}</span> · {when(k.at)}
                    <div className="text-muted">“{k.transcript}”</div>
                  </li>
                ))}
                {deliveries.map((d) => (
                  <li key={d.id} className="rounded-xl bg-mint-2 p-3 text-[14px]">
                    <div className="flex items-center gap-1.5 font-medium text-forest"><MessageCircle className="h-4 w-4" /> {d.label}</div>
                    <div className="text-muted">{when(d.at)} · {LANGUAGES[d.language as LangCode]?.label ?? d.language}</div>
                    <div className="mt-1 line-clamp-2 text-ink/80">{d.text}</div>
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
