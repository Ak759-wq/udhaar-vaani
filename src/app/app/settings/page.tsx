"use client";
import { useState } from "react";
import { CheckCircle2, CircleDashed, Info, QrCode, RotateCcw, Sparkles } from "lucide-react";
import { isValidUpiId, upiLink } from "@/lib/upi";
import { useT } from "@/components/useT";
import { toast } from "@/components/toast";
import { useAppData, useHydrated, actions } from "@/lib/store";
import { LANGUAGES, type LangCode } from "@/lib/ledger";
import { useHealth } from "@/components/useHealth";
import { PageSkeleton, PageTitle } from "@/components/ui";

const field = "mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[17px] text-ink focus:border-leaf";

function UpiSettings() {
  const data = useAppData();
  const { t } = useT();
  const [val, setVal] = useState(data.settings.upiId);
  const valid = isValidUpiId(val);
  const saved = data.settings.upiId && val === data.settings.upiId;
  return (
    <section id="upi" className="card scroll-mt-24 p-5 md:col-span-2 md:p-6" data-testid="upi-settings">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-mint text-forest"><QrCode className="h-5 w-5" /></span>
        <div>
          <h2 className="font-serif text-[26px] leading-tight text-forest">{t("UPI se paise lein", "UPI collect")}</h2>
          <p className="text-[15px] text-muted">{t("Ek baar UPI ID daaliye — reminders mein pay link aur har grahak ke liye QR.", "Add your UPI ID once — reminders get a pay link and every customer gets a QR.")}</p>
        </div>
      </div>
      <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); if (!valid) return; actions.updateSettings({ upiId: val.trim() }); toast(t("UPI ID save ho gaya", "UPI ID saved")); }}>
        <label className="flex-1 text-[14px] font-semibold text-muted">UPI ID
          <input value={val} onChange={(e) => setVal(e.target.value.trim())} placeholder="sharmastore@okicici" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={field} data-testid="upi-input" aria-invalid={!!val && !valid} />
        </label>
        <button disabled={!valid || !!saved} className="min-h-12 rounded-xl bg-forest px-6 font-semibold text-ivory disabled:opacity-50" data-testid="upi-save">{saved ? t("Saved", "Saved") : t("Save", "Save")}</button>
        {data.settings.upiId && <button type="button" onClick={() => { setVal(""); actions.updateSettings({ upiId: "" }); }} className="min-h-12 rounded-xl border border-forest/20 px-4 font-semibold">{t("Hatao", "Remove")}</button>}
      </form>
      {val && !valid && <p className="mt-2 text-[14px] font-medium text-rose">{t("UPI ID aisa dikhta hai: naam@bank (jaise 9876543210@ybl)", "A UPI ID looks like name@bank (e.g. 9876543210@ybl)")}</p>}
      {valid && <p className="mt-2 break-all text-[13.5px] text-muted">{t("Pay link ka namoona", "Sample pay link")}: <span className="text-ink">{upiLink({ upiId: val, payeeName: data.settings.shopName, amountPaise: 50000 })}</span></p>}
    </section>
  );
}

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
  const { t } = useT();
  if (!hydrated) return <PageSkeleton />;
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle hi="Dukaan" accent="settings" sub={t("Dukaan, bhasha, UPI aur engine ki sachchi jaankari", "Shop, language, UPI and honest engine status")} />
      <div className="grid gap-6 md:grid-cols-2">
        <UpiSettings />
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
          <label className="mt-3 block text-sm text-muted">Sunne ki bhasha · Speech language hint
            <select value={s.sttLanguage} onChange={(e) => actions.updateSettings({ sttLanguage: e.target.value as typeof s.sttLanguage })} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink">
              <option value="auto">Auto-detect</option><option value="hi">Hindi / Hinglish / Bhojpuri</option><option value="mr">Marathi</option><option value="ta">Tamil</option><option value="en">English</option>
            </select>
          </label>
          <label className="mt-3 block text-sm text-muted">{t("App ki bhasha (labels)", "Interface labels")}
            <select value={s.uiLang} onChange={(e) => actions.updateSettings({ uiLang: e.target.value as typeof s.uiLang })} className="mt-1 min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] text-ink" data-testid="ui-lang-select">
              <option value="both">Hinglish + English (default)</option><option value="hi">Hinglish / हिंदी</option><option value="en">English</option>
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
            <Row title="Speech-to-text" ok={!!health?.stt.configured} testId="status-stt"
              value={health ? health.stt.label : "checking…"}
              note={
                !health ? undefined
                  : health.stt.engine === "gemini" ? "Your recording is converted to 16 kHz WAV in the browser and sent to the server, which calls Google Gemini. The key stays on the server."
                  : health.stt.configured ? "Audio is sent to the server, which calls the speech API. Keys stay on the server. Add GEMINI_API_KEY to use Google Gemini (preferred)."
                  : "Add GEMINI_API_KEY on the server (free at aistudio.google.com/apikey) to turn on voice. Typing works fully meanwhile. OPENAI_API_KEY or GROQ_API_KEY also work as alternative Whisper engines."
              } />
            <Row title="Language understanding" ok testId="status-nlu" value={health?.nlu.label ?? "checking…"} note="Every amount is cross-checked by the deterministic Hinglish number parser. Nothing is saved without your confirmation." />
            <Row title="Voice replies (TTS)" ok testId="status-tts" value={health?.tts.label ?? "checking…"} note={health?.tts.engine === "openai" ? undefined : "Uses hi-IN / mr-IN / ta-IN / en-IN voices installed on this device."} />
            <Row title="Reminder delivery" ok={false} testId="status-msg" value="WhatsApp click-to-chat (real) · automated sending simulated" note="No SMS/WhatsApp Business API credentials configured — automated sends are logged and clearly labelled “Simulated delivery”." />
            <Row title="Storage" ok value="This device (localStorage)" note="Prototype: data stays in this browser." />
            <Row title="Offline" ok value="Installable app (PWA) · app shell cached" note="Install from the browser menu. With no internet the khata still opens and typed entries work; the mic needs a connection." />
          </ul>
          {health && (
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-cream/80 p-3 text-[13px] text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" /> Server keys: Google Gemini {health.keys.gemini ? "set" : "not set"} · OpenAI {health.keys.openai ? "set" : "not set"} · Groq {health.keys.groq ? "set" : "not set"}{health.mock ? " · TEST MODE (mocked)" : ""}</p>
          )}
        </section>
      </div>
    </div>
  );
}
