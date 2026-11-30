"use client";
/** Action cards for the newer voice workflows: daily summary, undo, new customer, bulk reminders, statement. */
import Link from "next/link";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarClock, Check, Copy, MessageCircle, Printer, Send, Undo2, UserPlus, Volume2, X } from "lucide-react";
import { formatINR, LANGUAGES, type Customer, type DailySummary, type LangCode, type Transaction } from "@/lib/ledger";
import { Avatar, Badge, Money } from "../ui";

type T = (hi: string, en: string, short?: boolean) => string;

const Header = ({ tone = "mint", children }: { tone?: "mint" | "amber" | "rose"; children: React.ReactNode }) => (
  <div className={`kicker flex items-center justify-between gap-2 px-5 py-2.5 ${tone === "amber" ? "bg-amber-soft text-amber-ink" : tone === "rose" ? "bg-rose-soft text-rose" : "bg-mint text-forest"}`}>{children}</div>
);

export function SummaryCard({ s, t, onSpeak }: { s: DailySummary; t: T; onSpeak: () => void }) {
  const date = new Date(s.date + "T12:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="card overflow-hidden" data-testid="summary-card">
      <Header><span>{t("Aaj ka hisaab", "Today's summary")}</span><span className="normal-case tracking-normal">{date}</span></Header>
      <div className="p-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-amber-soft/70 p-4">
            <div className="flex items-center gap-1.5 text-[14px] font-semibold text-amber-ink"><ArrowUpRight className="h-4 w-4" /> {t("Udhaar diya", "Credit given")}</div>
            <Money paise={s.givenTodayPaise} className="mt-1 block text-[30px] leading-tight text-ink" />
          </div>
          <div className="rounded-2xl bg-mint p-4">
            <div className="flex items-center gap-1.5 text-[14px] font-semibold text-forest"><ArrowDownLeft className="h-4 w-4" /> {t("Wapas mila", "Collected")}</div>
            <Money paise={s.collectedTodayPaise} className="mt-1 block text-[30px] leading-tight text-forest" />
          </div>
        </div>
        <div className="mt-3 flex items-end justify-between gap-3 rounded-2xl bg-forest p-4 text-ivory">
          <div>
            <div className="text-[14px] text-mint/85">{t("Kul baaki", "Total outstanding")}</div>
            <Money paise={s.totalOutstandingPaise} className="block text-[34px] leading-tight" />
          </div>
          <div className="text-right text-[13.5px] leading-snug text-mint/85">{t(`${s.customersWithDues} grahak`, `${s.customersWithDues} customers`, true)}<br />{t(`${s.entriesToday} entry aaj`, `${s.entriesToday} entries today`, true)}</div>
        </div>
        {s.topDues.length > 0 && (
          <>
            <div className="kicker mt-5 text-muted">{t("Sabse zyada baaki", "Top dues")}</div>
            <ol className="mt-2 divide-y divide-forest/8">
              {s.topDues.map((d, i) => (
                <li key={d.customerId} className="flex items-center gap-3 py-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cream text-[13px] font-bold text-forest">{i + 1}</span>
                  <Link href={`/app/customers/${d.customerId}`} className="min-w-0 flex-1 truncate font-semibold text-ink hover:underline">{d.name}</Link>
                  <Money paise={d.balancePaise} className="text-[17px] text-ink" />
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={onSpeak} className="flex min-h-11 items-center gap-2 rounded-full border border-forest/15 bg-paper px-4 text-[15px] font-semibold hover:bg-mint-2"><Volume2 className="h-4 w-4" /> {t("Phir suniye", "Hear again")}</button>
          <Link href="/app/dashboard" className="flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold text-forest hover:bg-mint/60">{t("Poora khata", "Full dashboard")} <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>
    </div>
  );
}

export function UndoCard({ tx, name, balancePaise, t, onYes, onNo, mic }: { tx: Transaction; name: string; balancePaise: number; t: T; onYes: () => void; onNo: () => void; mic: React.ReactNode }) {
  const after = balancePaise + (tx.type === "credit" ? -tx.amountPaise : tx.amountPaise);
  return (
    <div className="card overflow-hidden" data-testid="undo-card">
      <Header tone="rose"><span className="flex items-center gap-1.5"><Undo2 className="h-4 w-4" /> {t("Pichhli entry cancel?", "Undo last entry?")}</span></Header>
      <div className="p-5">
        <div className="flex items-center gap-3">
          <Avatar name={name} size={48} />
          <div className="min-w-0 flex-1">
            <div className="text-[18px] font-bold text-ink">{name}</div>
            <div className="text-[14px] text-muted">{tx.type === "credit" ? t("Udhaar diya", "Credit given") : t("Payment mila", "Payment received")} · {new Date(tx.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</div>
          </div>
          <Money paise={tx.amountPaise} sign={tx.type === "credit" ? "+" : "−"} className="text-[28px] text-ink" />
        </div>
        <p className="mt-4 rounded-2xl bg-cream/80 p-3 text-[15.5px] text-ink">
          {t("Entry mitegi nahi — ek ulti entry (reversal) judegi. Naya baaki:", "Nothing is deleted — an opposite reversal entry is added. New balance:")} <b className="money">{formatINR(after)}</b>
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button onClick={onYes} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-forest px-3 text-[16px] font-bold text-ivory hover:bg-forest-2 sm:text-[17px]" data-testid="undo-yes"><Check className="h-5 w-5 shrink-0" /> {t("Haan, cancel", "Yes, undo", true)}</button>
          <button onClick={onNo} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-forest/20 text-[17px] font-bold text-ink hover:bg-cream" data-testid="undo-no"><X className="h-5 w-5" /> {t("Nahi", "No")}</button>
        </div>
        {mic}
      </div>
    </div>
  );
}

export function NewCustomerCard({ name, phone, lang, amountPaise, t, onChange, onYes, onNo, mic }: {
  name: string; phone?: string; lang: LangCode; amountPaise?: number; t: T;
  onChange: (p: { customerName?: string; phone?: string; lang?: LangCode }) => void; onYes: () => void; onNo: () => void; mic: React.ReactNode;
}) {
  return (
    <div className="card overflow-hidden" data-testid="newcust-card">
      <Header><span className="flex items-center gap-1.5"><UserPlus className="h-4 w-4" /> {t("Naya grahak", "New customer", true)}</span>{amountPaise ? <span className="money normal-case tracking-normal">+{formatINR(amountPaise)}</span> : null}</Header>
      <div className="p-5">
        <p className="font-serif text-[26px] leading-tight text-forest">{t(`Naya grahak '${name}' banaun?`, `Add '${name}' as a new customer?`, true)}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-[14px] font-semibold text-muted">{t("Naam", "Name")}
            <input value={name} onChange={(e) => onChange({ customerName: e.target.value })} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[17px] font-medium text-ink" data-testid="newcust-name" />
          </label>
          <label className="text-[14px] font-semibold text-muted">{t("Phone (optional)", "Phone (optional)")}
            <input value={phone ?? ""} onChange={(e) => onChange({ phone: e.target.value.replace(/[^\d+ ]/g, "") })} inputMode="tel" placeholder="98765 43210" className="money mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[17px] font-semibold text-ink" data-testid="newcust-phone" />
          </label>
        </div>
        <div className="mt-3 text-[14px] font-semibold text-muted">{t("Grahak ki bhasha (reminder isi mein)", "Customer's language (for reminders)")}</div>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
          {(Object.keys(LANGUAGES) as LangCode[]).map((l) => (
            <button key={l} type="button" role="radio" aria-checked={l === lang} onClick={() => onChange({ lang: l })} className={`min-h-10 rounded-full px-3.5 text-[15px] font-semibold ${l === lang ? "bg-forest text-ivory" : "border border-forest/15 bg-white text-ink hover:bg-mint-2"}`}>{LANGUAGES[l].native}</button>
          ))}
        </div>
        <p className="mt-3 text-[14px] text-muted">{t("Bolkar bhi bata sakte hain: “nau aath saat…” ya “Marathi”.", "You can also say the number digit by digit, or a language name.", true)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button onClick={onYes} disabled={!name.trim()} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-forest px-3 text-[16px] font-bold text-ivory hover:bg-forest-2 disabled:opacity-50 sm:text-[17px]" data-testid="newcust-yes"><Check className="h-5 w-5 shrink-0" /> {t("Haan, banao", "Yes, add", true)}</button>
          <button onClick={onNo} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-forest/20 text-[17px] font-bold text-ink hover:bg-cream" data-testid="newcust-no"><X className="h-5 w-5" /> {t("Nahi", "No")}</button>
        </div>
        {mic}
      </div>
    </div>
  );
}

export interface BulkRow { customer: Customer; balancePaise: number; overdue: boolean; text: string }

export function BulkCard({ rows, sent, t, onWhatsApp, onSendAll, sending, onDone, mic }: {
  rows: BulkRow[]; sent: Record<string, "whatsapp" | "simulated">; t: T; sending: boolean;
  onWhatsApp: (r: BulkRow) => void; onSendAll: () => void; onDone: () => void; mic: React.ReactNode;
}) {
  const done = rows.filter((r) => sent[r.customer.id]).length;
  const pct = rows.length ? Math.round((done / rows.length) * 100) : 0;
  return (
    <div className="card overflow-hidden" data-testid="bulk-card">
      <Header tone="amber"><span className="flex items-center gap-1.5"><Send className="h-4 w-4" /> {t("Sabko reminder", "Bulk reminders")}</span><span data-testid="bulk-progress">{done}/{rows.length}</span></Header>
      <div className="p-5">
        <div className="h-2.5 overflow-hidden rounded-full bg-sand" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-leaf transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <ul className="mt-4 flex flex-col gap-2.5">
          {rows.map((r) => {
            const st = sent[r.customer.id];
            return (
              <li key={r.customer.id} className={`rounded-2xl border p-3 transition ${st ? "border-leaf/30 bg-mint-2" : "border-forest/10 bg-paper"}`} data-testid="bulk-row">
                <div className="flex items-center gap-3">
                  <Avatar name={r.customer.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-ink">{r.customer.name} {r.overdue && <Badge tone="rose">{t("Overdue", "Overdue")}</Badge>}</div>
                    <div className="text-[13.5px] text-muted">{LANGUAGES[r.customer.language].native} · <span className="money font-semibold text-ink">{formatINR(r.balancePaise)}</span></div>
                  </div>
                  {st ? (
                    <Badge tone="mint"><Check className="h-3.5 w-3.5" /> {st === "whatsapp" ? "WhatsApp" : t("Bheja (simulated)", "Sent (simulated)")}</Badge>
                  ) : (
                    <button onClick={() => onWhatsApp(r)} aria-label={`WhatsApp ${r.customer.name}`} className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-whatsapp px-3 text-[14px] font-bold text-white hover:brightness-110 sm:px-3.5" data-testid="bulk-whatsapp"><MessageCircle className="h-5 w-5 sm:h-4 sm:w-4" /> <span className="hidden sm:inline">WhatsApp</span></button>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-[14px] leading-snug text-ink/75">{r.text}</p>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <button onClick={onSendAll} disabled={sending || done === rows.length} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-forest text-[16px] font-bold text-ivory hover:bg-forest-2 disabled:opacity-60" data-testid="bulk-send-all">
            <Send className="h-5 w-5" /> {sending ? t("Bhej rahe hain…", "Sending…") : t("Baaki sabko bhejo (simulated)", "Send the rest (simulated)")}
          </button>
          <button onClick={onDone} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-forest/20 text-[16px] font-bold text-ink hover:bg-cream" data-testid="bulk-done">{done === rows.length ? t("Ho gaya", "Done") : t("Baad mein", "Later")}</button>
        </div>
        <p className="mt-2 text-center text-[13px] text-muted">{t("WhatsApp button asli chat kholta hai. 'Simulated' sirf log hai — SMS API key nahi hai.", "WhatsApp opens a real chat. 'Simulated' is a labelled log only — no SMS API keys.")}</p>
        {mic}
      </div>
    </div>
  );
}

export function StatementCard({ customer, text, t, onWhatsApp, onCopy }: { customer: Customer; text: string; t: T; onWhatsApp: () => void; onCopy: () => void }) {
  return (
    <div className="card overflow-hidden" data-testid="statement-card">
      <Header><span>{t("Khata statement", "Statement")}</span><span className="normal-case tracking-normal">{customer.name}</span></Header>
      <div className="p-5">
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl rounded-tl-md bg-[#e7f3e0] p-4 font-sans text-[15px] leading-relaxed text-ink" data-testid="statement-text">{text}</pre>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
          <button onClick={onWhatsApp} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-whatsapp text-[15px] font-bold text-white hover:brightness-110" data-testid="statement-whatsapp"><MessageCircle className="h-5 w-5" /> WhatsApp</button>
          <Link href={`/app/customers/${customer.id}/statement`} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-forest/15 text-[15px] font-bold text-forest hover:bg-mint-2"><Printer className="h-5 w-5" /> {t("Print / PDF", "Print / PDF")}</Link>
          <button onClick={onCopy} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-forest/15 text-[15px] font-bold text-forest hover:bg-mint-2"><Copy className="h-5 w-5" /> {t("Copy", "Copy")}</button>
        </div>
      </div>
    </div>
  );
}

export function DueChip({ date, t }: { date: string; t: T }) {
  const label = new Date(date + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return <Badge tone="amber"><CalendarClock className="h-3.5 w-3.5" /> {t(`${label} tak`, `due ${label}`)}</Badge>;
}
