"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Mic, Settings, Users } from "lucide-react";
import { Logo } from "./Logo";
import { useHealth } from "./useHealth";
import { useAppData, useHydrated } from "@/lib/store";

const NAV = [
  { href: "/app", label: "Bolo", en: "Speak", icon: Mic },
  { href: "/app/dashboard", label: "Khata", en: "Dashboard", icon: LayoutDashboard },
  { href: "/app/customers", label: "Grahak", en: "Customers", icon: Users },
  { href: "/app/settings", label: "Settings", en: "Setup", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { health } = useHealth();
  const data = useAppData();
  const hydrated = useHydrated();
  const active = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));
  return (
    <div className="paper min-h-dvh pb-28 md:pb-10">
      {health?.mock && (
        <div className="bg-amber px-4 py-1.5 text-center text-sm font-semibold text-ink" role="status">
          TEST MODE — speech providers are mocked (MOCK_PROVIDERS=1). Not for production.
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-forest/10 bg-ivory/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-6">
          <Logo href="/" />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] transition ${active(n.href) ? "bg-forest text-ivory" : "text-ink/80 hover:bg-mint"}`}
              >
                <n.icon className="h-4 w-4" aria-hidden />
                {n.label} <span className={`text-xs ${active(n.href) ? "text-ivory/70" : "text-muted"}`}>· {n.en}</span>
              </Link>
            ))}
          </nav>
          <div className="hidden text-right text-sm leading-tight text-muted sm:block md:hidden lg:block">
            <div className="font-medium text-ink">{hydrated ? data.settings.shopName : " "}</div>
            <div>{health ? health.stt.label.split("·")[0] : "…"}</div>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-5 md:px-6 md:pt-8">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-forest/10 bg-ivory/95 backdrop-blur md:hidden" aria-label="Main mobile">
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl" aria-current={active(n.href) ? "page" : undefined}>
              <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${active(n.href) ? "bg-forest text-ivory" : "text-ink/70"}`}>
                <n.icon className="h-5 w-5" aria-hidden />
              </span>
              <span className={`text-[12px] ${active(n.href) ? "font-semibold text-forest" : "text-muted"}`}>{n.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
