"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer, UserX } from "lucide-react";
import { useAppData, useHydrated } from "@/lib/store";
import { balanceOf, formatINR } from "@/lib/ledger";
import { txLabel } from "@/lib/statement";
import { dueLabel } from "@/lib/nlu/dates";
import { EmptyState, PageSkeleton } from "@/components/ui";
import { UpiQr } from "@/components/UpiQr";
import { LogoMark } from "@/components/Logo";
import { useT } from "@/components/useT";

export default function StatementPage() {
  const { id } = useParams<{ id: string }>();
  const data = useAppData();
  const hydrated = useHydrated();
  const { t } = useT();
  if (!hydrated) return <PageSkeleton />;
  const c = data.customers.find((x) => x.id === id);
  if (!c) return <div className="card mx-auto max-w-lg"><EmptyState icon={UserX} title={t("Grahak nahi mila", "Customer not found")} /></div>;

  const own = data.transactions.filter((x) => x.customerId === c.id).sort((a, b) => a.at.localeCompare(b.at));
  let run = 0;
  const rows = own.map((x) => { run += x.type === "credit" ? x.amountPaise : -x.amountPaise; return { x, bal: run }; });
  const bal = balanceOf(data.transactions, c.id);
  const credits = own.filter((x) => x.type === "credit").reduce((s, x) => s + x.amountPaise, 0);
  const payments = own.filter((x) => x.type === "payment").reduce((s, x) => s + x.amountPaise, 0);
  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/app/customers/${c.id}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-[15px] font-semibold text-muted hover:text-forest"><ArrowLeft className="h-4 w-4" /> {c.name}</Link>
        <button onClick={() => window.print()} className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 text-[15px] font-semibold text-ivory" data-testid="print-button"><Printer className="h-4 w-4" /> {t("Print / PDF save", "Print / Save PDF")}</button>
      </div>
      <article className="card print-sheet p-6 md:p-10" data-testid="statement-sheet">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-forest/15 pb-5">
          <div className="flex items-center gap-3">
            <LogoMark className="h-10 w-10" />
            <div>
              <div className="font-serif text-[26px] leading-tight text-forest">{data.settings.shopName}</div>
              <div className="text-[14px] text-muted">Khata statement · {today}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[14px] text-muted">{t("Grahak", "Customer")}</div>
            <div className="text-[20px] font-bold text-ink">{c.name}</div>
            {c.phone && <div className="money text-[14px] font-medium text-muted">+{c.phone.replace(/^(\d{2})(\d{5})(\d{5})$/, "$1 $2 $3")}</div>}
          </div>
        </header>
        <table className="mt-5 w-full text-left text-[15px]">
          <thead>
            <tr className="kicker border-b border-forest/15 text-muted">
              <th className="py-2 pr-2 font-bold">{t("Tareekh", "Date")}</th>
              <th className="py-2 pr-2 font-bold">{t("Vivaran", "Details")}</th>
              <th className="py-2 pr-2 text-right font-bold">{t("Udhaar", "Credit")}</th>
              <th className="py-2 pr-2 text-right font-bold">{t("Jama", "Paid")}</th>
              <th className="py-2 text-right font-bold">{t("Baaki", "Balance")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ x, bal: b }) => (
              <tr key={x.id} className="border-b border-forest/8 align-top">
                <td className="whitespace-nowrap py-2.5 pr-2 text-muted">{new Date(x.at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</td>
                <td className="py-2.5 pr-2">{txLabel(x, data.transactions)}{x.note && !x.reversalOf ? <span className="text-muted"> · {x.note}</span> : null}{x.dueDate ? <span className="text-muted"> · due {dueLabel(x.dueDate)}</span> : null}</td>
                <td className="money py-2.5 pr-2 text-right font-semibold">{x.type === "credit" ? formatINR(x.amountPaise) : ""}</td>
                <td className="money py-2.5 pr-2 text-right font-semibold text-leaf">{x.type === "payment" ? formatINR(x.amountPaise) : ""}</td>
                <td className="money py-2.5 text-right font-semibold">{formatINR(b)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-muted">{t("Koi entry nahi", "No entries")}</td></tr>}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <td className="pt-3" colSpan={2}>{t("Kul", "Total")}</td>
              <td className="money pt-3 pr-2 text-right">{formatINR(credits)}</td>
              <td className="money pt-3 pr-2 text-right text-leaf">{formatINR(payments)}</td>
              <td className="money pt-3 text-right text-[18px] text-forest" data-testid="statement-balance">{formatINR(bal)}</td>
            </tr>
          </tfoot>
        </table>
        {bal > 0 && <div className="mt-6 max-w-sm"><UpiQr upiId={data.settings.upiId} shopName={data.settings.shopName} amountPaise={bal} t={t} /></div>}
        <p className="mt-6 text-[13px] text-muted">{t("Udhaar Vaani se banaya gaya. Koi galti ho to dukaan par batayein.", "Generated by Udhaar Vaani. Please tell the shop about any mistake.")}</p>
      </article>
    </div>
  );
}
