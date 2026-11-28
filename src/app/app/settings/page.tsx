"use client";
import { CheckCircle2, CircleDashed, Info, RotateCcw, Sparkles } from "lucide-react";
import { useAppData, useHydrated, actions } from "@/lib/store";
import { LANGUAGES, type LangCode } from "@/lib/ledger";
import { WHISPER_MODELS, type WhisperSize } from "@/lib/transcription/browser";
import { useHealth } from "@/components/useHealth";
import { PageTitle } from "@/components/ui";

function Row({ title, value, ok, note, testId }: { title: string; value: string; ok: boolean; note?: string; testId?: string }) {
  return (
    <li className="flex items-start gap-3 py-3.5">
      {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-leaf" /> : <CircleDashed className="mt-0.5 h-5 w-5 shrink-0 text-amber" />}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium text-ink">{title}</div>
        <div className="text-[14.5px] text-ink/80" data-testid={testId}>{value}</div>
        {note && <div className="mt-0.5 text-[13px] text-muted">{note}</div>}
      </div>
    </li>
  );
}

export default function SettingsPage() {
  const data = useAppData();
  const hydrated = useHydrated();
  const { health, offline } = useHealth();
  const s = data.settings;
  if (!hydrated) return null;
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle hi="Dukaan" accent="settings" en="Shop, language and honest engine status" />
      <div className="grid gap-6 md:grid-cols-2">
        <section className="card p-5 md:p-6">
          <h2 className="font-serif text-[26px] text-forest">Dukaan · Shop</h2>
          <label className="mt-3 block text-sm text-muted">Dukaan ka naam · Shop name
            <input value={s.shopName} onChange={(e) => actions.updateSettings({ shopName: e.target.value })} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink" data-testid="shop-name" />
          </label>
          <label className="mt-3 block text-sm text-muted">Aapki bhasha · Shopkeeper language (assistant voice)
            <select value={s.shopkeeperLang} onChange={(e) => actions.updateSettings({ shopkeeperLang: e.target.value as LangCode })} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink">
              {Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v.native} · {v.label}</option>)}
            </select>
          </label>
          <label className="mt-3 block text-sm text-muted">Sunne ki bhasha · Speech language hint for Whisper
            <select value={s.sttLanguage} onChange={(e) => actions.updateSettings({ sttLanguage: e.target.value as typeof s.sttLanguage })} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink">
              <option value="auto">Auto-detect</option><option value="hi">Hindi / Hinglish / Bhojpuri</option><option value="mr">Marathi</option><option value="ta">Tamil</option><option value="en">English</option>
            </select>
          </label>
          <label className="mt-3 block text-sm text-muted">In-browser Whisper model (used when no server key)
            <select value={s.whisperModel} onChange={(e) => actions.updateSettings({ whisperModel: e.target.value as WhisperSize })} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink">
              {Object.entries(WHISPER_MODELS).map(([k, v]) => <option key={k} value={k}>{v.label} · ~{v.approxMB} MB</option>)}
            </select>
          </label>
          <label className="mt-4 flex min-h-11 items-center gap-3 text-[15px] text-ink">
            <input type="checkbox" checked={s.voiceOutput} onChange={(e) => actions.updateSettings({ voiceOutput: e.target.checked })} className="h-5 w-5 accent-[#1f3b2c]" /> Bolkar jawab dein · Spoken replies
          </label>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-forest/10 pt-4">
            <button onClick={() => actions.seedDemo()} className="flex min-h-11 items-center gap-2 rounded-full bg-mint px-4 text-[15px] text-forest" data-testid="settings-seed"><Sparkles className="h-4 w-4" /> Demo data load</button>
            <button onClick={() => { if (confirm("Saara khata mita dein? This clears all local data.")) actions.reset(); }} className="flex min-h-11 items-center gap-2 rounded-full border border-rose/30 px-4 text-[15px] text-rose" data-testid="settings-reset"><RotateCcw className="h-4 w-4" /> Reset demo</button>
          </div>
        </section>

        <section className="card p-5 md:p-6">
          <h2 className="font-serif text-[26px] text-forest">Engine status <span className="font-sans text-sm text-muted">· honest</span></h2>
          {offline && <p className="mt-2 rounded-xl bg-rose-soft p-3 text-sm">Server unreachable — showing local status only.</p>}
          <ul className="mt-1 divide-y divide-forest/8">
            <Row title="Speech-to-text (Whisper)" ok testId="status-stt"
              value={health ? (health.stt.server ? health.stt.label : `${WHISPER_MODELS[s.whisperModel].label} running in this browser (transformers.js, WebGPU/WASM)`) : "checking…"}
              note={health?.stt.server ? "Audio is sent to the server, which calls the Whisper API. Keys stay on the server." : "No key needed. Model downloads once and is cached; audio never leaves the device. Add GROQ_API_KEY or OPENAI_API_KEY for server Whisper (better Hinglish accuracy)."} />
            <Row title="Language understanding" ok testId="status-nlu" value={health?.nlu.label ?? "checking…"} note="Every amount is cross-checked by the deterministic Hinglish number parser. Nothing is saved without your confirmation." />
            <Row title="Voice replies (TTS)" ok testId="status-tts" value={health?.tts.label ?? "checking…"} note={health?.tts.engine === "openai" ? undefined : "Uses hi-IN / mr-IN / ta-IN / en-IN voices installed on this device."} />
            <Row title="Reminder delivery" ok={false} testId="status-msg" value="WhatsApp click-to-chat (real) · automated sending simulated" note="No SMS/WhatsApp Business API credentials configured — automated sends are logged and clearly labelled “Simulated delivery”." />
            <Row title="Storage" ok value="This device (localStorage)" note="Prototype: data stays in this browser." />
          </ul>
          {health && (
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-cream/80 p-3 text-[13px] text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" /> Server keys: OpenAI {health.keys.openai ? "set" : "not set"} · Groq {health.keys.groq ? "set" : "not set"}{health.mock ? " · TEST MODE (mocked)" : ""}</p>
          )}
        </section>
      </div>
    </div>
  );
}
