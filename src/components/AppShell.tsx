"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { LayoutDashboard, Mic, Settings, Users, WifiOff } from "lucide-react";
import { Logo } from "./Logo";
import { useHealth } from "./useHealth";
import { useOnline } from "./useOnline";
import { useT } from "./useT";
import { Toaster } from "./toast";
import { actions } from "@/lib/store";
import type { UiLang } from "@/lib/i18n";

const NAV = [
  { href: "/app", hi: "Bolo", en: "Speak", icon: Mic },
  { href: "/app/dashboard", hi: "Khata", en: "Dashboard", icon: LayoutDashboard },
  { href: "/app/customers", hi: "Grahak", en: "Customers", icon: Users },
  { href: "/app/settings", hi: "Settings", en: "Settings", icon: Settings },
];

/** Short status chip: never wraps, full detail lives in Settings. */
export function EngineDot() {
  const { health, offline } = useHealth();
  const online = useOnline();
  const off = offline || !online;
  const ok = !off && !!health?.stt.configured;
  const label = off ? "Offline" : !health ? "…" : health.stt.engine === "gemini" ? "Gemini voice" : health.stt.engine === "mock" ? "Test voice" : health.stt.configured ? "Whisper voice" : "Typing mode";
  return (
    <Link href="/app/settings" className="inline-flex min-h-9 items-center gap-2 whitespace-nowrap rounded-full border border-forest/12 bg-paper px-3 text-[13px] font-semibold text-ink/80 hover:bg-mint-2" title="Engine status" data-testid="header-engine">
      {off ? <WifiOff className="h-3.5 w-3.5 text-rose" aria-hidden /> : <span className={`h-2 w-2 rounded-full ${ok ? "bg-leaf" : "bg-amber"}`} aria-hidden />}
      {label}
    </Link>
  );
}

function LangToggle() {
  const { mode } = useT();
  const opts: { v: UiLang; label: string; aria: string }[] = [
    { v: "both", label: "हि+En", aria: "Hindi and English labels" },
    { v: "hi", label: "हिंदी", aria: "Hindi labels" },
    { v: "en", label: "En", aria: "English labels" },
  ];
  return (
    <div className="inline-flex items-center rounded-full border border-forest/12 bg-paper p-0.5" role="radiogroup" aria-label="Interface language" data-testid="ui-lang">
      {opts.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={mode === o.v} aria-label={o.aria} onClick={() => actions.updateSettings({ uiLang: o.v })}
          className={`min-h-8 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-bold transition ${mode === o.v ? "bg-forest text-ivory" : "text-ink/70 hover:bg-mint-2"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { health } = useHealth();
  const online = useOnline();
  const { t, mode } = useT();
  const active = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  return (
    <div className="paper app-type min-h-dvh pb-32 md:pb-12">
      {health?.mock && (
        <div className="no-print bg-amber px-4 py-1.5 text-center text-sm font-bold text-ink" role="status">
          TEST MODE — speech providers are mocked (MOCK_PROVIDERS=1). Not for production.
        </div>
      )}
      {!online && (
        <div className="no-print flex items-center justify-center gap-2 bg-forest px-4 py-2 text-center text-[14px] font-semibold text-ivory" role="status" data-testid="offline-banner">
          <WifiOff className="h-4 w-4" aria-hidden /> {t("Offline — khata isi phone par hai, type karke entry karein", "Offline — your khata is on this phone; type to add entries")}
        </div>
      )}
      <header className="no-print sticky top-0 z-30 border-b border-forest/10 bg-ivory/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:h-[72px] md:px-6">
          <Logo href="/" />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[15px] font-semibold transition ${active(n.href) ? "bg-forest text-ivory shadow-[var(--shadow-card)]" : "text-ink/75 hover:bg-mint"}`}>
                <n.icon className="h-4 w-4" aria-hidden />
                {mode === "en" ? n.en : n.hi}
                {mode === "both" && n.hi !== n.en && <span className={`hidden text-[13px] font-medium lg:inline ${active(n.href) ? "text-ivory/70" : "text-muted"}`}>· {n.en}</span>}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <div className="hidden lg:block"><EngineDot /></div>
            <LangToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-10">
        {children}
      </main>
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-forest/10 bg-ivory/95 shadow-[0_-8px_24px_-16px_rgba(31,59,44,0.25)] backdrop-blur-md md:hidden" aria-label="Main mobile">
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2">
          {NAV.map((n) => {
            const on = active(n.href);
            return (
              <Link key={n.href} href={n.href} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl" aria-current={on ? "page" : undefined} data-testid={`tab-${n.en.toLowerCase()}`}>
                <span className={`flex h-8 w-16 items-center justify-center rounded-full transition-all duration-300 ${on ? "bg-forest text-ivory" : "text-ink/65"}`}>
                  <n.icon className="h-5 w-5" aria-hidden />
                </span>
                <span className={`text-[12.5px] leading-none ${on ? "font-bold text-forest" : "font-medium text-muted"}`}>{mode === "en" ? n.en : n.hi}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      <Toaster />
    </div>
  );
}
