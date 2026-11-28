import type { LucideIcon } from "lucide-react";

export function PageTitle({ hi, en, accent, children }: { hi: string; accent?: string; en: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-serif text-[42px] leading-none text-forest md:text-[54px]">
          {hi} {accent && <em className="text-leaf">{accent}</em>}
        </h1>
        <p className="mt-2 text-[16px] text-muted">{en}</p>
      </div>
      {children}
    </div>
  );
}

export function Stat({ icon: Icon, label, en, value, tone = "forest", testId }: { icon: LucideIcon; label: string; en: string; value: string; tone?: "forest" | "amber" | "mint"; testId?: string }) {
  const toneCls = tone === "amber" ? "bg-amber-soft text-[#8a6410]" : tone === "mint" ? "bg-mint text-forest" : "bg-forest text-ivory";
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${toneCls}`}><Icon className="h-[18px] w-[18px]" aria-hidden /></span>
        <div className="leading-tight">
          <div className="text-[15px] font-medium text-ink">{label}</div>
          <div className="text-[12.5px] text-muted">{en}</div>
        </div>
      </div>
      <div className="mt-4 font-serif text-[40px] leading-none text-forest" data-testid={testId}>{value}</div>
    </div>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  const hues = ["#dcebdc", "#fbf0d0", "#e6efe0", "#f1e6d6", "#e2ece9"];
  const bg = hues[name.length % hues.length];
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full font-semibold text-forest" style={{ width: size, height: size, background: bg, fontSize: size * 0.36 }} aria-hidden>
      {initials}
    </span>
  );
}

export function LangPill({ code, label }: { code: string; label: string }) {
  return <span className="rounded-full bg-mint-2 px-2.5 py-0.5 text-[12.5px] font-medium text-forest ring-1 ring-forest/10" title={code}>{label}</span>;
}
