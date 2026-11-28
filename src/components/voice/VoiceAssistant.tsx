"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowRight, Check, Download, Keyboard, MessageCircle, Mic, RotateCcw, Send, Sparkles, UserRound, Volume2, X } from "lucide-react";
import { MicButton, Waveform, type MicVisual } from "./MicButton";
import { flowReducer, initialFlow, answeringPhase, type FlowState, type Phase } from "@/lib/flow/machine";
import { decide, applyClarification, emptyNlu, type Decision } from "@/lib/nlu/validate";
import { ruleUnderstand, yesNo } from "@/lib/nlu/rules";
import type { NluResult } from "@/lib/nlu/schema";
import { balanceOf, formatINR, proposeClaim, verifyClaim, rejectClaim, LANGUAGES, type LangCode } from "@/lib/ledger";
import { buildReminder, interpretEdit } from "@/lib/reminders";
import { whatsappLink, makeDelivery } from "@/lib/messaging";
import { VoiceRecorder, MicError } from "@/lib/transcription/recorder";
import { transcribe, SttError } from "@/lib/transcription";
import { loadBrowserWhisper, isModelReady, onDownloadProgress, WHISPER_MODELS, wasModelDownloadedBefore, type DownloadProgress } from "@/lib/transcription/browser";
import { LANG_LABEL } from "@/lib/transcription/shared";
import { speak, stopSpeaking } from "@/lib/tts";
import { actions, getState, useAppData, useHydrated } from "@/lib/store";
import { useHealth } from "../useHealth";

interface Bubble { id: number; who: "you" | "customer" | "vaani"; text: string; lang?: string | null; engine?: string }

const EXAMPLES = ["Sharma ji ka do hazaar chaar sau udhaar hai", "Ramesh ji ka kitna baaki hai?", "Sharma ji ko yaad dila do", "Gupta aunty ne paanch sau jama kiye"];

export function VoiceAssistant() {
  const params = useSearchParams();
  const data = useAppData();
  const hydrated = useHydrated();
  const { health, offline } = useHealth();
  const [flow, dispatch] = useReducer(flowReducer, initialFlow);
  const flowRef = useRef<FlowState>(flow);
  flowRef.current = flow;
  const recorder = useRef<VoiceRecorder | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [typed, setTyped] = useState("");
  const [showType, setShowType] = useState(false);
  const [download, setDownload] = useState<DownloadProgress | null>(null);
  const [modelLoading, setModelLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [replyFor, setReplyFor] = useState<string | null>(params.get("reply"));
  const [lastReminderFor, setLastReminderFor] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const bubbleId = useRef(0);
  const cardRef = useRef<HTMLDivElement>(null);

  const settings = data.settings;
  const serverStt = !!health?.stt.server;
  const ttsServer = health?.tts.engine === "openai";

  const say = useCallback(
    (text: string, lang: string = settings.shopkeeperLang) => {
      setBubbles((b) => [...b, { id: ++bubbleId.current, who: "vaani", text }]);
      if (settings.voiceOutput) void speak(text, lang, ttsServer);
    },
    [settings.shopkeeperLang, settings.voiceOutput, ttsServer],
  );
  const addBubble = (b: Omit<Bubble, "id">) => setBubbles((x) => [...x.slice(-7), { ...b, id: ++bubbleId.current }]);

  useEffect(() => onDownloadProgress(setDownload), []);

  // deep link from a customer profile: /app?remind=<id>
  const remindHandled = useRef(false);
  useEffect(() => {
    const id = params.get("remind");
    if (!id || remindHandled.current || !hydrated || !health) return;
    const c = getState().customers.find((x) => x.id === id);
    if (!c) return;
    remindHandled.current = true;
    void handleUtterance(`${c.name} ko yaad dila do`, "typed");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, hydrated, health]);

  // pre-warm the in-browser model if it was downloaded before (instant from cache)
  useEffect(() => {
    if (!health || serverStt) return;
    if (wasModelDownloadedBefore(settings.whisperModel) && !isModelReady(settings.whisperModel)) {
      setModelLoading(true);
      loadBrowserWhisper(settings.whisperModel).catch(() => {}).finally(() => setModelLoading(false));
    }
  }, [health, serverStt, settings.whisperModel]);

  const ensureModel = useCallback(() => {
    if (serverStt || isModelReady(settings.whisperModel) || modelLoading) return;
    setModelLoading(true);
    setLoadError(null);
    loadBrowserWhisper(settings.whisperModel)
      // don't interrupt an ongoing recording; the transcription step reports the failure
      .catch((e) => setLoadError(`Whisper model download failed: ${(e as Error).message}. Internet check karein ya type karein.`))
      .finally(() => setModelLoading(false));
  }, [serverStt, settings.whisperModel, modelLoading]);

  // ---------------- core: handle an utterance (spoken or typed) ----------------
  const ctxFor = (mode: "shopkeeper" | "customer", customerId?: string) => {
    const s = getState();
    return { customers: s.customers, txs: s.transactions, mode, customerId };
  };

  async function understand(text: string, mode: "shopkeeper" | "customer"): Promise<NluResult> {
    const names = getState().customers.map((c) => c.name);
    try {
      const res = await fetch("/api/understand", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, customers: names, mode }) });
      if (!res.ok) throw new Error();
      const j = await res.json();
      return { ...j.nlu, engine: j.engine } as NluResult;
    } catch {
      return ruleUnderstand(text, getState().customers, mode); // offline: local rule engine
    }
  }

  async function applyDecision(d: Decision) {
    const s = getState();
    if (d.kind === "confirm") {
      dispatch({ type: "DECIDED", decision: d });
      say(d.prompt);
    } else if (d.kind === "clarify") {
      dispatch({ type: "DECIDED", decision: d });
      say(d.question);
    } else if (d.kind === "balance" || d.kind === "info") {
      dispatch({ type: "DECIDED", decision: d });
      say(d.speech);
    } else if (d.kind === "reminder") {
      const c = s.customers.find((x) => x.id === d.customerId)!;
      const bal = balanceOf(s.transactions, c.id);
      let draft = buildReminder(c.language, { name: c.name, amountPaise: bal, shop: s.settings.shopName });
      if (health && health.nlu.engine !== "rules") draft = await polish(draft, c.language, "", formatINR(bal));
      dispatch({ type: "REMINDER_DRAFT", customerId: c.id, draft, lang: c.language, tone: "warm" });
      setBubbles((b) => [...b, { id: ++bubbleId.current, who: "vaani", text: `Reminder (${LANGUAGES[c.language].label}) taiyaar hai — sunaa rahi hoon. Bhej doon? 'Haan' boliye, ya badlav batayein.` }]);
      if (s.settings.voiceOutput) {
        await speak(draft, c.language, ttsServer);
        await speak("Kya main yeh reminder bhej doon?", s.settings.shopkeeperLang, ttsServer);
      }
    } else if (d.kind === "claim") {
      const claim = proposeClaim(s.transactions, d.customerId, d.amountPaise, flowRef.current.lastTranscript ?? "");
      actions.addClaim(claim);
      dispatch({ type: "CLAIM", claim });
      say(`${d.speech} Pichhla baaki ${formatINR(claim.previousBalancePaise)}, naya baaki ${formatINR(claim.proposedBalancePaise)} hoga.`);
    }
  }

  async function polish(draft: string, lang: string, instruction: string, amountText: string): Promise<string> {
    try {
      const r = await fetch("/api/reminder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft, language: lang, instruction, amountText }) });
      if (!r.ok) return draft;
      return (await r.json()).text ?? draft;
    } catch {
      return draft;
    }
  }

  function saveConfirmed(d: Extract<Decision, { kind: "confirm" }>, source: "voice" | "typed") {
    let customerId = d.customerId;
    if (!customerId) customerId = actions.addCustomer({ name: d.customerName }).id;
    actions.addTransaction({ customerId, type: d.intent === "add_credit" ? "credit" : "payment", amountPaise: d.amountPaise, source, transcript: flowRef.current.lastTranscript ?? undefined });
    const bal = balanceOf(getState().transactions, customerId);
    const msg = `Ho gaya! ${d.customerName} ka naya baaki ${formatINR(bal)} hai.`;
    dispatch({ type: "SAVED", message: msg });
    say(msg);
  }

  function sendReminder(p: Extract<Phase, { name: "reminder_review" }>, channel: "whatsapp_link" | "simulated") {
    const c = getState().customers.find((x) => x.id === p.customerId);
    if (!c) return;
    actions.logDelivery(makeDelivery(c.id, p.draft, p.lang, channel));
    if (channel === "whatsapp_link") window.open(whatsappLink(p.draft, c.phone), "_blank", "noopener");
    setLastReminderFor(c.id);
    const msg = channel === "whatsapp_link" ? `Reminder WhatsApp mein khol diya — ${c.name} ko bhej dijiye.` : `Reminder bhej diya (simulated delivery). ${c.name} ka jawab aaye to "Grahak ka jawab" dabayein.`;
    dispatch({ type: "SAVED", message: msg });
    say(msg);
  }

  function verify(p: Extract<Phase, { name: "claim_review" }>, ok: boolean) {
    const c = getState().customers.find((x) => x.id === p.claim.customerId);
    if (ok) {
      const { claim, tx } = verifyClaim(p.claim);
      actions.resolveClaim(claim, tx);
      const msg = `Verify ho gaya. ${c?.name} ka naya baaki ${formatINR(balanceOf(getState().transactions, p.claim.customerId))} hai.`;
      dispatch({ type: "SAVED", message: msg });
      say(msg);
    } else {
      actions.resolveClaim(rejectClaim(p.claim));
      const msg = "Theek hai, claim reject kar diya. Khata nahi badla.";
      dispatch({ type: "INFO", message: msg });
      say(msg);
    }
    setReplyFor(null);
  }

  async function handleUtterance(text: string, source: "voice" | "typed", meta?: { language?: string | null; engine?: string; display?: string }) {
    const clean = text.trim();
    if (!clean) return;
    const before = flowRef.current;
    const answering = answeringPhase(before);
    const customerMode = !!replyFor && !answering;
    addBubble({ who: customerMode ? "customer" : "you", text: meta?.display ?? clean, lang: meta?.language, engine: meta?.engine });
    dispatch({ type: "TRANSCRIBED", text: clean });
    stopSpeaking();

    try {
      if (answering && answering.name === "confirming") {
        const yn = yesNo(clean);
        if (yn === "confirm") return saveConfirmed(answering.decision, source);
        if (yn === "deny") { dispatch({ type: "DENY" }); return say("Theek hai, kuch save nahi kiya."); }
        // anything else = a corrected command
      }
      if (answering && answering.name === "claim_review") {
        const yn = yesNo(clean);
        if (yn) return verify(answering, yn === "confirm");
        dispatch({ type: "CLAIM", claim: answering.claim });
        return say("Kripya 'haan' ya 'nahi' boliye — kya payment mil gaya?");
      }
      if (answering && answering.name === "reminder_review") {
        const yn = yesNo(clean);
        if (yn === "confirm") return sendReminder(answering, "simulated");
        if (yn === "deny") { dispatch({ type: "DENY" }); return say("Theek hai, reminder nahi bheja."); }
        const ed = interpretEdit(clean, answering);
        const c = getState().customers.find((x) => x.id === answering.customerId)!;
        const bal = balanceOf(getState().transactions, c.id);
        let draft = answering.draft;
        if (ed.understood) draft = buildReminder(ed.lang, { name: c.name, amountPaise: bal, shop: getState().settings.shopName, dueDate: ed.dueDate }, ed.tone);
        else if (health && health.nlu.engine !== "rules") draft = await polish(answering.draft, answering.lang, clean, formatINR(bal));
        else {
          dispatch({ type: "REMINDER_DRAFT", customerId: c.id, draft, lang: answering.lang, tone: answering.tone, dueDate: answering.dueDate });
          return say("Badlav samajh nahi aaya. 'Chhota karo', 'aur politely', 'Marathi mein' ya '5 tarikh tak' boliye.");
        }
        dispatch({ type: "REMINDER_DRAFT", customerId: c.id, draft, lang: ed.lang, tone: ed.tone, dueDate: ed.dueDate });
        setBubbles((b) => [...b, { id: ++bubbleId.current, who: "vaani", text: "Reminder badal diya. Bhej doon?" }]);
        if (getState().settings.voiceOutput) { await speak(draft, ed.lang, ttsServer); await speak("Bhej doon?", getState().settings.shopkeeperLang, ttsServer); }
        return;
      }
      if (answering && answering.name === "clarifying") {
        const r = applyClarification(answering.reason, answering.pending, clean, ctxFor("shopkeeper"));
        if (r.cancelled) { dispatch({ type: "DENY" }); return say("Theek hai, cancel kar diya."); }
        const nlu = r.transcript ? await understand(r.transcript, "shopkeeper") : emptyNlu();
        return applyDecision(decide(nlu, r.transcript, ctxFor("shopkeeper"), r.pending));
      }
      // fresh command (or customer reply)
      const mode = customerMode ? "customer" : "shopkeeper";
      const nlu = await understand(clean, mode);
      return applyDecision(decide(nlu, clean, ctxFor(mode, customerMode ? replyFor! : undefined)));
    } catch (e) {
      dispatch({ type: "ERROR", message: (e as Error).message || "Kuch gadbad ho gayi. Dobara koshish karein." });
    }
  }

  // ---------------- mic ----------------
  async function onMic() {
    const st = flowRef.current.phase.name;
    if (st === "listening") return stopAndTranscribe();
    stopSpeaking();
    ensureModel();
    const rec = new VoiceRecorder();
    try {
      await rec.start();
    } catch (e) {
      const msg = e instanceof MicError ? e.message : "Microphone start nahi hua.";
      setShowType(true);
      return dispatch({ type: "ERROR", message: msg });
    }
    recorder.current = rec;
    setAnalyser(rec.analyser);
    dispatch({ type: "START_LISTENING", mode: replyFor && !answeringPhase(flowRef.current) ? "customer" : undefined });
  }

  async function stopAndTranscribe() {
    const rec = recorder.current;
    if (!rec) return;
    dispatch({ type: "STOP_LISTENING" });
    setAnalyser(null);
    try {
      const recording = await rec.stop();
      recorder.current = null;
      // TEST MODE hook: only used when the server reports MOCK_PROVIDERS=1
      let mockTranscript: string | undefined;
      if (health?.mock) {
        const q = JSON.parse(localStorage.getItem("uv:test-transcripts") ?? "[]") as string[];
        mockTranscript = q.shift();
        localStorage.setItem("uv:test-transcripts", JSON.stringify(q));
      }
      const r = await transcribe(recording, {
        serverEngine: serverStt,
        model: settings.whisperModel,
        language: settings.sttLanguage,
        customers: getState().customers.map((c) => c.name),
        mockTranscript,
      });
      await handleUtterance(r.text, "voice", { language: r.language, engine: r.engine });
    } catch (e) {
      const msg = e instanceof SttError || e instanceof MicError ? e.message : "Transcription failed. Dobara boliye ya type karein.";
      if (e instanceof SttError && e.code === "network") setShowType(true);
      dispatch({ type: "ERROR", message: msg });
    }
  }

  // keyboard: space toggles mic
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && (e.target as HTMLElement)?.tagName === "BODY") { e.preventDefault(); void onMic(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const p = flow.phase;
  useEffect(() => {
    if (["confirming", "clarifying", "reminder_review", "claim_review", "done", "error"].includes(p.name) && window.innerWidth < 1024)
      setTimeout(() => cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }, [p.name]);
  // while answering by voice, keep the question card on screen
  const v: Phase = (p.name === "listening" || p.name === "transcribing") && flow.awaiting ? flow.awaiting : p;
  const answerMic = (
    <button type="button" onClick={onMic} disabled={p.name === "transcribing" || p.name === "understanding"} className={`mx-auto mt-3 flex min-h-12 items-center gap-2 rounded-full px-5 text-[15px] font-medium ${p.name === "listening" ? "bg-rose text-white" : "bg-mint text-forest hover:bg-mint/70"}`} data-testid="answer-mic">
      <Mic className="h-4 w-4" /> {p.name === "listening" ? "Rokein · Stop" : p.name === "transcribing" ? "Whisper likh raha hai…" : "Bolkar jawab dein · Answer by voice"}
    </button>
  );
  const visual: MicVisual = p.name === "listening" ? "listening" : p.name === "transcribing" || p.name === "understanding" ? "processing" : "idle";
  const replyCustomer = replyFor ? data.customers.find((c) => c.id === replyFor) : null;
  const waitingModel = !serverStt && modelLoading && p.name === "transcribing";
  const answeringNow = answeringPhase(flow);

  const statusLine =
    p.name === "listening"
      ? replyCustomer ? `Grahak bol rahe hain… · Recording ${replyCustomer.name}'s reply` : "Sun rahi hoon… boliye · Listening"
      : p.name === "transcribing"
        ? waitingModel ? "Whisper model taiyaar ho raha hai… · Preparing Whisper" : "Whisper likh raha hai… · Transcribing"
        : p.name === "understanding"
          ? "Samajh rahi hoon… · Understanding"
          : answeringNow
            ? "Jawab dene ke liye mic dabayein · Tap to answer"
            : replyCustomer ? `Mic dabakar ${replyCustomer.name} ka jawab record karein` : "Mic dabayein aur boliye · Tap & speak";

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10">
      <section className="flex flex-col items-center" aria-label="Voice assistant">
        {/* engine status / config */}
        <EngineChip health={health} offline={offline} serverStt={serverStt} model={settings.whisperModel} />

        {!hydrated ? null : data.customers.length === 0 && !data.seeded ? (
          <div className="card mt-4 w-full max-w-md p-4 text-center">
            <p className="text-[15px] text-ink">Khata khaali hai · Your khata is empty.</p>
            <p className="mt-1 text-sm text-muted">Boliye &ldquo;Sharma ji ka 200 udhaar likho&rdquo; — ya demo data load karein.</p>
            <button onClick={() => actions.seedDemo()} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-mint px-5 text-[15px] font-medium text-forest hover:bg-mint/70" data-testid="seed-demo">
              <Sparkles className="h-4 w-4" /> Demo data load karein · Load demo
            </button>
          </div>
        ) : null}

        {replyCustomer && (
          <div className="mt-4 flex items-center gap-2 rounded-full border border-amber/40 bg-amber-soft px-4 py-2 text-sm text-ink" data-testid="reply-mode">
            <UserRound className="h-4 w-4" /> Customer reply mode · <b>{replyCustomer.name}</b>
            <button onClick={() => setReplyFor(null)} className="ml-1 flex h-8 w-8 items-center justify-center rounded-full hover:bg-amber/20" aria-label="Exit customer reply mode"><X className="h-4 w-4" /></button>
          </div>
        )}

        <h1 className="mt-6 text-center font-serif text-[40px] leading-[1.02] text-forest md:text-[52px]">
          {replyCustomer ? <>Grahak ka <em className="text-leaf">jawab</em></> : <>Bolo, khata <em className="text-leaf">likh gaya.</em></>}
        </h1>
        <p className="mt-2 text-center text-[17px] text-muted" aria-live="polite" data-testid="status-line">{statusLine}</p>

        <div className="mt-4">
          <MicButton state={visual} onPress={onMic} label={p.name === "listening" ? "Stop recording" : "Start speaking"} />
        </div>
        <Waveform analyser={analyser} active={p.name === "listening"} />

        {download && !download.done && modelLoading && download.total > 0 && (
          <div className="mt-3 w-full max-w-sm" data-testid="model-progress">
            <div className="mb-1 flex items-center justify-between text-sm text-muted">
              <span className="flex items-center gap-1.5"><Download className="h-4 w-4" /> Downloading Whisper model, ~{WHISPER_MODELS[settings.whisperModel].approxMB} MB, once</span>
              <span>{Math.round((download.loaded / download.total) * 100)}%</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-sand"><div className="h-full rounded-full bg-leaf transition-all" style={{ width: `${(download.loaded / download.total) * 100}%` }} /></div>
          </div>
        )}

        {loadError && p.name !== "listening" && (
          <p className="mt-2 max-w-sm rounded-xl bg-rose-soft px-3 py-2 text-center text-sm text-ink" role="alert">{loadError}</p>
        )}

        {/* typing fallback */}
        <div className="mt-4 w-full max-w-md">
          {showType || !hydrated ? null : (
            <button onClick={() => setShowType(true)} className="mx-auto flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] text-muted hover:bg-mint/60" data-testid="show-type">
              <Keyboard className="h-4 w-4" /> Type karein · Type instead
            </button>
          )}
          {showType && (
            <form
              onSubmit={(e) => { e.preventDefault(); const t = typed; setTyped(""); void handleUtterance(t, "typed"); }}
              className="flex items-center gap-2 rounded-full border border-forest/15 bg-white p-1.5 pl-5 shadow-[var(--shadow-card)]"
            >
              <label htmlFor="typed" className="sr-only">Type a command</label>
              <input id="typed" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={answeringNow ? "haan / nahi / jawab…" : "Sharma ji ka 200 udhaar…"} className="min-h-11 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted/70" data-testid="typed-input" autoComplete="off" />
              <button type="submit" className="flex h-11 w-11 items-center justify-center rounded-full bg-forest text-ivory" aria-label="Send" data-testid="typed-send"><Send className="h-4 w-4" /></button>
            </form>
          )}
        </div>

        {!answeringNow && p.name !== "listening" && hydrated && data.customers.length > 0 && (
          <div className="mt-4 flex max-w-lg flex-wrap justify-center gap-2" aria-label="Try saying">
            {EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => handleUtterance(ex, "typed")} className="min-h-10 rounded-full border border-forest/12 bg-white/70 px-3.5 text-[13.5px] text-ink/80 hover:border-leaf hover:bg-mint-2">
                &ldquo;{ex}&rdquo;
              </button>
            ))}
          </div>
        )}
      </section>

      {/* conversation + action cards */}
      <section className="flex flex-col gap-4" aria-label="Conversation">
        <div className="order-2 flex flex-col gap-2.5" aria-live="polite">
          {bubbles.length === 0 && (
            <div className="card p-5 text-[15px] text-muted">
              <p className="font-serif text-2xl text-forest">Namaste{hydrated ? `, ${settings.shopName}` : ""} 🙏</p>
              <p className="mt-2">Main aapka khata sambhaalti hoon. Udhaar likhwaiye, baaki poochiye, ya kisi grahak ko pyaar se yaad dilwaiye.</p>
              <p className="mt-1 text-sm">I record credit, read balances and send polite reminders — every entry is confirmed by you first.</p>
            </div>
          )}
          <AnimatePresence initial={false}>
            {bubbles.map((b, i) => (
              <motion.div key={b.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`${i < bubbles.length - 4 ? "hidden" : "flex"} ${b.who === "vaani" ? "justify-start" : "justify-end"}`}>
                <div className={`max-w-[88%] rounded-[20px] px-4 py-3 text-[16px] leading-snug ${b.who === "vaani" ? "rounded-bl-md bg-white text-ink shadow-[var(--shadow-card)]" : b.who === "customer" ? "rounded-br-md bg-amber-soft text-ink" : "rounded-br-md bg-forest text-ivory"}`} data-testid={`bubble-${b.who}`}>
                  {b.who !== "vaani" && (
                    <div className={`mb-1 flex flex-wrap items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-wide ${b.who === "you" ? "text-mint/80" : "text-muted"}`}>
                      {b.who === "customer" ? "Grahak · Customer" : "Aap · You"}
                      {b.lang && <span className={`rounded-full px-2 py-0.5 normal-case ${b.who === "you" ? "bg-ivory/15" : "bg-white"}`} data-testid="lang-chip">{LANG_LABEL[b.lang] ?? b.lang}</span>}
                      {b.engine && <span className="normal-case opacity-80">· {b.engine}</span>}
                    </div>
                  )}
                  {b.who === "vaani" && <Volume2 className="mr-1.5 inline h-4 w-4 text-leaf" aria-hidden />}
                  {b.text}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <AnimatePresence mode="wait">
          <motion.div ref={cardRef} className="order-1 scroll-mt-20" key={v.name + (v.name === "reminder_review" ? v.draft.length : "")} initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
            {v.name === "understanding" && (
              <div className="card flex items-center gap-3 p-4 text-muted"><span className="dot-bounce text-2xl text-leaf"><span>•</span><span>•</span><span>•</span></span> Samajh rahi hoon…</div>
            )}

            {v.name === "confirming" && (
              <div className="card overflow-hidden" data-testid="confirm-card">
                <div className={`px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] ${v.decision.intent === "add_credit" ? "bg-mint text-forest" : "bg-amber-soft text-ink"}`}>
                  {v.decision.intent === "add_credit" ? "Udhaar · Add credit" : "Payment jama · Record payment"} {v.decision.newCustomer && "· Naya grahak"}
                </div>
                <div className="p-5">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[15px] text-muted">{v.decision.customerName}</div>
                      <div className="font-serif text-[52px] leading-none text-forest" data-testid="confirm-amount">{formatINR(v.decision.amountPaise)}</div>
                    </div>
                    {v.decision.customerId && (
                      <div className="text-right text-sm text-muted">
                        Abhi baaki<br />
                        <b className="text-ink">{formatINR(balanceOf(data.transactions, v.decision.customerId))}</b> → <b className="text-forest">{formatINR(balanceOf(data.transactions, v.decision.customerId) + (v.decision.intent === "add_credit" ? 1 : -1) * v.decision.amountPaise)}</b>
                      </div>
                    )}
                  </div>
                  <p className="mt-3 text-[17px] text-ink">{v.decision.prompt}</p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <button onClick={() => handleUtterance("haan", "typed")} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-forest text-[18px] font-semibold text-ivory hover:bg-forest-2" data-testid="confirm-yes"><Check className="h-5 w-5" /> Haan · Yes</button>
                    <button onClick={() => handleUtterance("nahi", "typed")} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-forest/20 text-[18px] font-semibold text-ink hover:bg-cream" data-testid="confirm-no"><X className="h-5 w-5" /> Nahi · No</button>
                  </div>
                  {answerMic}
                </div>
              </div>
            )}

            {v.name === "clarifying" && (
              <div className="card border-amber/40 p-5" data-testid="clarify-card">
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-amber"><AlertTriangle className="h-4 w-4" /> Pakka karna hai · Please clarify</div>
                <p className="mt-2 font-serif text-[30px] leading-tight text-forest">{v.question}</p>
                {v.options.length > 0 && (
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    {v.options.map((o) => (
                      <button key={o.value} onClick={() => handleUtterance(o.value, "typed", { display: o.label })} className="min-h-14 rounded-2xl border-2 border-forest/15 bg-white px-4 text-[18px] font-semibold text-forest hover:border-leaf hover:bg-mint-2" data-testid="clarify-option">{o.label}</button>
                    ))}
                  </div>
                )}
                {answerMic}
              </div>
            )}

            {v.name === "reminder_review" && (() => {
              const c = data.customers.find((x) => x.id === v.customerId);
              return (
                <div className="card overflow-hidden" data-testid="reminder-card">
                  <div className="flex items-center justify-between bg-mint px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-forest">
                    <span>Reminder · {LANGUAGES[v.lang].label} · {v.tone === "warm" ? "Warm" : v.tone === "short" ? "Short" : "Extra polite"}</span>
                    <span>{c?.name}</span>
                  </div>
                  <div className="p-5">
                    <div className="relative rounded-2xl rounded-tl-md bg-[#e7f3e0] p-4 text-[16.5px] leading-relaxed text-ink" data-testid="reminder-text">{v.draft}</div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(["hi", "bho", "mr", "ta", "en"] as LangCode[]).map((l) => (
                        <button key={l} onClick={() => handleUtterance(`${LANGUAGES[l].label} mein`, "typed")} className={`min-h-10 rounded-full px-3 text-sm ${l === v.lang ? "bg-forest text-ivory" : "border border-forest/15 bg-white text-ink hover:bg-mint-2"}`}>{LANGUAGES[l].native}</button>
                      ))}
                      <button onClick={() => handleUtterance("thoda chhota karo", "typed")} className="min-h-10 rounded-full border border-forest/15 bg-white px-3 text-sm hover:bg-mint-2">Chhota · Shorter</button>
                      <button onClick={() => handleUtterance("aur politely likho", "typed")} className="min-h-10 rounded-full border border-forest/15 bg-white px-3 text-sm hover:bg-mint-2">Aur vinamra · More polite</button>
                      <button onClick={() => speak(v.draft, v.lang, ttsServer)} className="flex min-h-10 items-center gap-1 rounded-full border border-forest/15 bg-white px-3 text-sm hover:bg-mint-2"><Volume2 className="h-4 w-4" /> Suniye</button>
                    </div>
                    <form onSubmit={(e) => { e.preventDefault(); if (editText.trim()) { const t = editText; setEditText(""); void handleUtterance(t, "typed"); } }} className="mt-3">
                      <label htmlFor="edit" className="sr-only">Edit instruction</label>
                      <input id="edit" value={editText} onChange={(e) => setEditText(e.target.value)} placeholder="Badlav boliye/likhiye: '5 tarikh tak', 'Marathi mein'…" className="min-h-11 w-full rounded-xl border border-forest/15 bg-white px-3 text-[15px] outline-none" />
                    </form>
                    <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                      <button onClick={() => sendReminder(v, "whatsapp_link")} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#1f7a4d] text-[17px] font-semibold text-white hover:bg-[#186a42]" data-testid="send-whatsapp"><MessageCircle className="h-5 w-5" /> WhatsApp par bhejo</button>
                      <button onClick={() => handleUtterance("haan bhej do", "typed")} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-forest text-[17px] font-semibold text-ivory hover:bg-forest-2" data-testid="approve-reminder"><Check className="h-5 w-5" /> Haan, bhejo · Approve</button>
                    </div>
                    <p className="mt-2 text-center text-xs text-muted">&ldquo;Haan&rdquo; = simulated delivery log (no SMS API keys). WhatsApp opens a real chat with the message prefilled.</p>
                    {answerMic}
                    <button onClick={() => handleUtterance("nahi", "typed")} className="mx-auto mt-1 flex min-h-11 items-center px-4 text-[15px] text-muted underline-offset-4 hover:underline">Rehne do · Cancel</button>
                  </div>
                </div>
              );
            })()}

            {v.name === "claim_review" && (() => {
              const c = data.customers.find((x) => x.id === v.claim.customerId);
              return (
                <div className="card overflow-hidden border-amber/50" data-testid="claim-card">
                  <div className="bg-amber-soft px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink">Payment claim · Pending verification</div>
                  <div className="p-5">
                    <p className="text-[15px] text-muted">{c?.name} ne kaha: <i>&ldquo;{v.claim.transcript}&rdquo;</i></p>
                    <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-2xl bg-cream p-3"><dt className="text-[12px] text-muted">Pichhla · Previous</dt><dd className="font-serif text-[26px] text-ink">{formatINR(v.claim.previousBalancePaise)}</dd></div>
                      <div className="rounded-2xl bg-amber-soft p-3"><dt className="text-[12px] text-muted">Claim</dt><dd className="font-serif text-[26px] text-ink" data-testid="claim-amount">−{formatINR(v.claim.amountPaise)}</dd></div>
                      <div className="rounded-2xl bg-mint p-3"><dt className="text-[12px] text-muted">Naya · Proposed</dt><dd className="font-serif text-[26px] text-forest" data-testid="claim-proposed">{formatINR(v.claim.proposedBalancePaise)}</dd></div>
                    </dl>
                    <p className="mt-3 text-[16px] text-ink">Kya aapko {formatINR(v.claim.amountPaise)} mil gaye? Verify karne par hi khata badlega.</p>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <button onClick={() => handleUtterance("haan", "typed")} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-forest text-[17px] font-semibold text-ivory" data-testid="verify-claim"><Check className="h-5 w-5" /> Haan, mil gaye</button>
                      <button onClick={() => handleUtterance("nahi", "typed")} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-forest/20 text-[17px] font-semibold" data-testid="reject-claim"><X className="h-5 w-5" /> Nahi mile</button>
                    </div>
                    {answerMic}
                  </div>
                </div>
              );
            })()}

            {(v.name === "done" || v.name === "error") && (
              <div className={`card flex flex-col gap-3 p-5 ${v.name === "error" ? "border-rose/40 bg-rose-soft/60" : v.tone === "success" ? "border-leaf/30 bg-mint-2" : ""}`} data-testid={v.name === "error" ? "error-card" : "result-card"} role={v.name === "error" ? "alert" : "status"}>
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${v.name === "error" ? "bg-rose text-white" : "bg-forest text-ivory"}`}>{v.name === "error" ? <AlertTriangle className="h-5 w-5" /> : <Check className="h-5 w-5" />}</span>
                  <p className="text-[17px] leading-snug text-ink">{v.message}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {v.name === "error" && (
                    <button onClick={onMic} className="flex min-h-11 items-center gap-2 rounded-full bg-forest px-4 text-[15px] text-ivory"><RotateCcw className="h-4 w-4" /> Dobara boliye · Retry</button>
                  )}
                  {v.name === "error" && !showType && (
                    <button onClick={() => setShowType(true)} className="flex min-h-11 items-center gap-2 rounded-full border border-forest/20 px-4 text-[15px]"><Keyboard className="h-4 w-4" /> Type karein</button>
                  )}
                  {lastReminderFor && v.name === "done" && !replyFor && (
                    <button onClick={() => { setReplyFor(lastReminderFor); dispatch({ type: "RESET" }); }} className="flex min-h-11 items-center gap-2 rounded-full bg-amber-soft px-4 text-[15px] font-medium text-ink ring-1 ring-amber/40" data-testid="record-customer-reply">
                      <UserRound className="h-4 w-4" /> Grahak ka jawab record karein · Customer reply
                    </button>
                  )}
                  <Link href="/app/dashboard" className="flex min-h-11 items-center gap-1 rounded-full px-3 text-[15px] text-forest hover:bg-mint/60">Khata dekhein <ArrowRight className="h-4 w-4" /></Link>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>
    </div>
  );
}

function EngineChip({ health, offline, serverStt, model }: { health: ReturnType<typeof useHealth>["health"]; offline: boolean; serverStt: boolean; model: "base" | "small" }) {
  if (offline)
    return (
      <div className="flex items-center gap-2 rounded-full bg-rose-soft px-4 py-2 text-sm text-ink" role="alert">
        <AlertTriangle className="h-4 w-4 text-rose" /> Server se connect nahi ho paaye · Offline — typing + local rules still work
      </div>
    );
  return (
    <Link href="/app/settings" className="inline-flex items-center gap-2 rounded-full border border-forest/12 bg-white/80 py-1.5 pl-1.5 pr-4 text-[13.5px] text-ink/80 shadow-[var(--shadow-card)] hover:bg-mint-2" data-testid="engine-chip">
      <span className="rounded-full bg-mint px-2.5 py-0.5 text-[12px] font-semibold text-forest">Whisper</span>
      {health ? (serverStt ? health.stt.label : `${WHISPER_MODELS[model].label} · in-browser, free`) : "checking…"}
    </Link>
  );
}
