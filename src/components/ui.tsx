import type { LucideIcon } from "lucide-react";
import { formatINR } from "@/lib/ledger";

export function PageTitle({ hi, en, accent, sub, children }: { hi: string; accent?: string; en?: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-serif text-[40px] leading-[1.05] text-forest md:text-[52px]">
          {hi} {accent && <em className="text-leaf">{accent}</em>}
        </h1>
        {(sub ?? en) && <p className="mt-2 text-[16px] text-muted md:text-[17px]">{sub ?? en}</p>}
      </div>
      {children}
    </div>
  );
}

export function Money({ paise, className = "", sign }: { paise: number; className?: string; sign?: "+" | "−" }) {
  return <span className={`money ${className}`}>{sign}{formatINR(paise)}</span>;
}

export function Stat({ icon: Icon, label, value, tone = "forest", hint, testId }: { icon: LucideIcon; label: string; value: string; tone?: "forest" | "amber" | "mint" | "rose"; hint?: string; testId?: string }) {
  const toneCls = tone === "amber" ? "bg-amber-soft text-amber-ink" : tone === "mint" ? "bg-mint text-forest" : tone === "rose" ? "bg-rose-soft text-rose" : "bg-forest text-ivory";
  return (
    <div className="card rise flex flex-col justify-between gap-5 p-5 md:p-6">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${toneCls}`}><Icon className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 pt-0.5 text-[15px] font-semibold leading-snug text-ink">{label}</div>
      </div>
      <div>
        <div className="money text-[34px] leading-none text-forest md:text-[36px]" data-testid={testId}>{value}</div>
        {hint && <div className="mt-2 text-[13.5px] text-muted">{hint}</div>}
      </div>
    </div>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  const hues = ["#dcebdc", "#fbf0d0", "#e3eee0", "#f1e6d6", "#dfece8"];
  const bg = hues[name.length % hues.length];
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full font-bold text-forest ring-1 ring-forest/10" style={{ width: size, height: size, background: bg, fontSize: size * 0.36 }} aria-hidden>
      {initials}
    </span>
  );
}

export function LangPill({ code, label }: { code: string; label: string }) {
  return <span className="inline-flex items-center rounded-full bg-mint-2 px-2.5 py-0.5 text-[13px] font-semibold text-forest ring-1 ring-forest/10" title={code}>{label}</span>;
}

export function Badge({ tone = "mint", children, testId }: { tone?: "mint" | "amber" | "rose" | "cream"; children: React.ReactNode; testId?: string }) {
  const cls = tone === "rose" ? "bg-rose-soft text-rose ring-rose/25" : tone === "amber" ? "bg-amber-soft text-amber-ink ring-amber/30" : tone === "cream" ? "bg-cream text-muted ring-forest/10" : "bg-mint text-forest ring-forest/10";
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-bold ring-1 ${cls}`} data-testid={testId}>{children}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="mt-3 h-5 w-80 max-w-full" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-3xl" />)}
      </div>
      <Skeleton className="mt-6 h-72 rounded-3xl" />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, body, children }: { icon: LucideIcon; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="relative flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-mint/70" />
        <span className="absolute inset-3 rounded-full bg-mint-2" />
        <Icon className="relative h-8 w-8 text-forest" strokeWidth={1.7} aria-hidden />
      </span>
      <p className="mt-4 font-serif text-[24px] leading-tight text-forest">{title}</p>
      {body && <p className="mt-1.5 max-w-sm text-[15.5px] text-muted">{body}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}
