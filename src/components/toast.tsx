"use client";
import { useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

type Tone = "success" | "info" | "error";
interface Item { id: number; text: string; tone: Tone }

let items: Item[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(text: string, tone: Tone = "success") {
  const id = ++seq;
  items = [...items.slice(-2), { id, text, tone }];
  emit();
  setTimeout(() => { items = items.filter((i) => i.id !== id); emit(); }, 3600);
}

const EMPTY: Item[] = [];
export function Toaster() {
  const list = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => items, () => EMPTY);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[96px] z-50 flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite" data-toaster>
      {list.map((i) => (
        <div key={i.id} className="rise pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl bg-forest px-4 py-3 text-[15px] font-medium text-ivory shadow-[var(--shadow-float)]" role="status" data-testid="toast">
          {i.tone === "error" ? <AlertTriangle className="h-5 w-5 shrink-0 text-amber" /> : i.tone === "info" ? <Info className="h-5 w-5 shrink-0 text-mint" /> : <CheckCircle2 className="h-5 w-5 shrink-0 text-mint" />}
          {i.text}
        </div>
      ))}
    </div>
  );
}
