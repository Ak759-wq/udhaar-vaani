"use client";
import { useEffect, useState } from "react";

export interface Health {
  ok: boolean;
  stt: { engine: string; model: string | null; server: boolean; configured: boolean; label: string };
  nlu: { engine: string; model: string | null; label: string };
  tts: { engine: string; label: string };
  messaging: { engine: string; label: string };
  keys: { gemini: boolean; openai: boolean; groq: boolean };
  mock: boolean;
}

let cache: Health | null = null;
let inflight: Promise<Health | null> | null = null;

export function fetchHealth(): Promise<Health | null> {
  if (cache) return Promise.resolve(cache);
  inflight ??= fetch("/api/health", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (cache = j))
    .catch(() => null)
    .finally(() => (inflight = null));
  return inflight;
}

export function useHealth(): { health: Health | null; offline: boolean } {
  const [health, setHealth] = useState<Health | null>(cache);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchHealth().then((h) => {
      if (!alive) return;
      setHealth(h);
      setOffline(!h);
    });
    return () => { alive = false; };
  }, []);
  return { health, offline };
}
