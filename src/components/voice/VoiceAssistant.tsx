"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowRight, Check, HandHeart, KeyRound, Keyboard, MessageCircle, Mic, QrCode, RotateCcw, Send, Sparkles, UserRound, Volume2, WifiOff, X } from "lucide-react";
import { MicButton, Waveform, type MicVisual } from "./MicButton";
import { BulkCard, DueChip, NewCustomerCard, StatementCard, SummaryCard, UndoCard, type BulkRow } from "./cards";
import { flowReducer, initialFlow, answeringPhase, type FlowState, type Phase } from "@/lib/flow/machine";
import { decide, applyClarification, emptyNlu, type Decision } from "@/lib/nlu/validate";
import { ruleUnderstand, yesNo } from "@/lib/nlu/rules";
import type { NluResult } from "@/lib/nlu/schema";
import { ageing, balanceOf, formatINR, summarySpeech, proposeClaim, verifyClaim, rejectClaim, LANGUAGES, type LangCode } from "@/lib/ledger";
import { parsePhone } from "@/lib/nlu/dates";
import { isValidUpiId, upiFooter, upiLink } from "@/lib/upi";
import { statementText } from "@/lib/statement";
import { buildReminder, interpretEdit } from "@/lib/reminders";
import { whatsappLink, makeDelivery } from "@/lib/messaging";
import { VoiceRecorder, MicError } from "@/lib/transcription/recorder";
import { transcribe, SttError } from "@/lib/transcription";
import { LANG_LABEL } from "@/lib/transcription/shared";
import { speak, stopSpeaking } from "@/lib/tts";
import { actions, getState, useAppData, useHydrated } from "@/lib/store";
import { useHealth } from "../useHealth";
import { useOnline } from "../useOnline";
import { useT } from "../useT";
import { toast } from "../toast";

interface Bubble { id: number; who: "you" | "customer" | "vaani"; text: string; lang?: string | null; engine?: string }

const EXAMPLES = [
  "Sharma ji ka do hazaar chaar sau udhaar hai",
  "Ramesh ji ka kitna baaki hai?",
  "Sharma ji ko yaad dila do",
  "Gupta aunty ne paanch sau jama kiye",
  "Aaj ka hisaab batao",
  "Galti ho gayi",
  "Sabko reminder bhejo",
];

function langFromText(text: string): LangCode | null {
  const t = text.toLowerCase();
  const map: [RegExp, LangCode][] = [[/marathi|मराठी/, "mr"], [/tamil|தமிழ்|तमिल/, "ta"], [/bhojpuri|भोजपुरी/, "bho"], [/english|angrezi|अंग्रेज़ी|अंग्रेजी/, "en"], [/hindi|हिंदी|हिन्दी/, "hi"]];
  for (const [re, l] of map) if (re.test(t)) return l;
  return null;
}

export function VoiceAssistant() {
  const params = useSearchParams();
  const data = useAppData();
  const hydrated = useHydrated();
  const { health, offline: serverDown } = useHealth();
  const online = useOnline();
  const offline = serverDown || !online;
  const { t } = useT();
  const [bulkSent, setBulkSent] = useState<Record<string, "whatsapp" | "simulated">>({});
  const [bulkSending, setBulkSending] = useState(false);
  const [flow, dispatch] = useReducer(flowReducer, initialFlow);
  const flowRef = useRef<FlowState>(flow);
  flowRef.current = flow;
  const recorder = useRef<VoiceRecorder | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [typed, setTyped] = useState("");
  const [showType, setShowType] = useState(false);
  const [keyNudge, setKeyNudge] = useState(false);
  const [replyFor, setReplyFor] = useState<string | null>(params.get("reply"));
  const [lastReminderFor, setLastReminderFor] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const bubbleId = useRef(0);
  const bulkSentRef = useRef(bulkSent);
  bulkSentRef.current = bulkSent;
  const cardRef = useRef<HTMLDivElement>(null);

  const settings = data.settings;
  /** true only once health has loaded and says no speech engine is configured */
  const voiceMissing = !!health && !health.stt.configured;
  const ttsServer = health?.tts.engine === "openai";

  const say = useCallback(
    (text: string, lang: string = settings.shopkeeperLang) => {
      setBubbles((b) => [...b, { id: ++bubbleId.current, who: "vaani", text }]);
      if (settings.voiceOutput) void speak(text, lang, ttsServer);
    },
    [settings.shopkeeperLang, settings.voiceOutput, ttsServer],
  );
  const addBubble = (b: Omit<Bubble, "id">) => setBubbles((x) => [...x.slice(-7), { ...b, id: ++bubbleId.current }]);

  // deep link from a customer profile: /app?remind=<id>
  const remindHandled = useRef(false);
  useEffect(() => {
    if (remindHandled.current || !hydrated || (!health && !offline)) return;
    const id = params.get("remind") ?? params.get("statement");
    const c = id ? getState().customers.find((x) => x.id === id) : null;
    let cmd: string | null = null;
    if (c && params.get("remind")) cmd = `${c.name} ko yaad dila do`;
    else if (c) cmd = `${c.name} ka statement share karo`;
    else if (params.get("summary")) cmd = "Aaj ka hisaab batao";
    else if (params.get("bulk")) cmd = "Sabko reminder bhejo";
    if (!cmd) return;
    remindHandled.current = true;
    void handleUtterance(cmd, "typed");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, hydrated, health, offline]);

  // no speech key on the server: keep the typing box open so the app stays fully usable
  useEffect(() => {
    if (voiceMissing || offline) setShowType(true);
  }, [voiceMissing, offline]);

  // ---------------- core: handle an utterance (spoken or typed) ----------------
  const ctxFor = (mode: "shopkeeper" | "customer", customerId?: string) => {
    const s = getState();
    return { customers: s.customers, txs: s.transactions, mode, customerId, offerNewCustomer: true };
  };

  /** UPI collect line for a customer's current balance, when the shopkeeper saved a UPI ID. */
  const upiFor = (customerId: string): string | null => {
    const s = getState();
    const bal = balanceOf(s.transactions, customerId);
    if (!isValidUpiId(s.settings.upiId) || bal <= 0) return null;
    return upiLink({ upiId: s.settings.upiId, payeeName: s.settings.shopName, amountPaise: bal });
  };
  const withUpi = (draft: string, lang: LangCode, customerId: string) => {
    const link = upiFor(customerId);
    return link ? `${draft}\n\n${upiFooter(lang, link)}` : draft;
  };
  const bulkRows = (ids: string[]): BulkRow[] => {
    const s = getState();
    const order = ageing(s.customers, s.transactions).rows;
    return order
      .filter((r) => ids.includes(r.customer.id))
      .map((r) => ({
        customer: r.customer, balancePaise: r.balancePaise, overdue: r.overdue,
        text: withUpi(buildReminder(r.customer.language, { name: r.customer.name, amountPaise: r.balancePaise, shop: s.settings.shopName }, "warm"), r.customer.language, r.customer.id),
      }));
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
    } else if (d.kind === "balance" || d.kind === "info" || d.kind === "undo" || d.kind === "summary" || d.kind === "statement" || d.kind === "new_customer") {
      dispatch({ type: "DECIDED", decision: d, defaultLang: s.settings.shopkeeperLang });
      say(d.speech);
    } else if (d.kind === "bulk") {
      setBulkSent({});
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
    actions.addTransaction({ customerId, type: d.intent === "add_credit" ? "credit" : "payment", amountPaise: d.amountPaise, source, transcript: flowRef.current.lastTranscript ?? undefined, ...(d.dueDate ? { dueDate: d.dueDate } : {}) });
    const bal = balanceOf(getState().transactions, customerId);
    const msg = `Ho gaya! ${d.customerName} ka naya baaki ${formatINR(bal)} hai.`;
    dispatch({ type: "SAVED", message: msg });
    toast(t("Khate mein save ho gaya", "Saved to khata"));
    say(msg);
  }

  function undoConfirmed(p: Extract<Phase, { name: "undo_review" }>) {
    try {
      actions.reverseTransaction(p.tx.id);
    } catch (e) {
      dispatch({ type: "ERROR", message: (e as Error).message });
      return;
    }
    const bal = balanceOf(getState().transactions, p.tx.customerId);
    const msg = `Entry cancel ho gayi. ${p.customerName} ka baaki ab ${formatINR(bal)} hai.`;
    dispatch({ type: "SAVED", message: msg });
    toast(t("Entry cancel — reversal joda", "Undone — reversal added"), "info");
    say(msg);
  }

  async function createCustomer(p: Extract<Phase, { name: "new_customer" }>, over: { phone?: string; lang?: LangCode } = {}) {
    const name = p.customerName.trim();
    if (!name) return say("Kripya naam batayein.");
    const phone = over.phone ?? p.phone;
    const c = actions.addCustomer({ name, phone: phone ? parsePhone(phone) ?? phone.replace(/\D/g, "") : undefined, language: over.lang ?? p.lang });
    toast(t(`Naya grahak: ${c.name}`, `New customer: ${c.name}`));
    if (p.pending.intent) {
      const d = decide(emptyNlu(), "", ctxFor("shopkeeper"), { ...p.pending, customerId: c.id, customerName: c.name, newCustomer: false });
      return applyDecision(d);
    }
    const msg = `${c.name} ka naya khata khul gaya.`;
    dispatch({ type: "SAVED", message: msg });
    say(msg);
  }

  function sendBulkWhatsApp(r: BulkRow) {
    actions.logDelivery(makeDelivery(r.customer.id, r.text, r.customer.language, "whatsapp_link"));
    window.open(whatsappLink(r.text, r.customer.phone), "_blank", "noopener");
    setBulkSent((x) => ({ ...x, [r.customer.id]: "whatsapp" }));
  }

  async function sendBulkAll(rows: BulkRow[]) {
    setBulkSending(true);
    let n = 0;
    for (const r of rows) {
      if (bulkSentRef.current[r.customer.id]) continue;
      await new Promise((res) => setTimeout(res, 350));
      actions.logDelivery(makeDelivery(r.customer.id, r.text, r.customer.language, "simulated"));
      setBulkSent((x) => ({ ...x, [r.customer.id]: "simulated" }));
      n++;
    }
    setBulkSending(false);
    const msg = `${n} reminder bhej diye (simulated delivery).`;
    toast(msg);
    say(msg);
  }

  function sendReminder(p: Extract<Phase, { name: "reminder_review" }>, channel: "whatsapp_link" | "simulated") {
    const c = getState().customers.find((x) => x.id === p.customerId);
    if (!c) return;
    const text = withUpi(p.draft, p.lang, c.id);
    actions.logDelivery(makeDelivery(c.id, text, p.lang, channel));
    if (channel === "whatsapp_link") window.open(whatsappLink(text, c.phone), "_blank", "noopener");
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
      if (answering && answering.name === "undo_review") {
        const yn = yesNo(clean);
        if (yn === "confirm") return undoConfirmed(answering);
        if (yn === "deny") { dispatch({ type: "DENY" }); return say("Theek hai, entry waise hi rahegi."); }
        dispatch({ type: "DECIDED", decision: { kind: "undo", tx: answering.tx, customerName: answering.customerName, speech: "" } });
        return say("Kripya 'haan' ya 'nahi' boliye — pichhli entry cancel karni hai?");
      }
      if (answering && answering.name === "new_customer") {
        const phone = parsePhone(clean) ?? undefined;
        const lang = langFromText(clean) ?? undefined;
        const yn = yesNo(clean);
        if (yn === "deny") { dispatch({ type: "DENY" }); return say("Theek hai, naya grahak nahi banaya."); }
        if (yn === "confirm") return createCustomer(answering, { phone, lang });
        if (phone || lang) {
          dispatch({ type: "NEW_CUSTOMER_UPDATE", phone, lang });
          const bits = [phone ? `number ${phone.replace(/(\d{5})(\d{5})/, "$1 $2")}` : "", lang ? `bhasha ${LANGUAGES[lang].label}` : ""].filter(Boolean).join(", ");
          return say(`Likh liya — ${bits}. Ab banaun? 'Haan' boliye.`);
        }
        dispatch({ type: "NEW_CUSTOMER_UPDATE" });
        return say("'Haan' ya 'nahi' boliye — ya phone number aur bhasha batayein.");
      }
      if (answering && answering.name === "bulk_reminders") {
        const yn = yesNo(clean);
        if (yn === "confirm") { dispatch({ type: "DECIDED", decision: { kind: "bulk", customerIds: answering.customerIds, speech: "" } }); return sendBulkAll(bulkRows(answering.customerIds)); }
        if (yn === "deny") { dispatch({ type: "DENY" }); return say("Theek hai, abhi reminder nahi bheje."); }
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
    if (offline) {
      setShowType(true);
      setTimeout(() => (document.getElementById("typed") as HTMLInputElement | null)?.focus(), 50);
      return dispatch({ type: "ERROR", message: "Offline — type karein. Internet nahi hai, par typed entries isi phone par save hoti hain." });
    }
    if (voiceMissing) {
      setShowType(true);
      setKeyNudge(true);
      setTimeout(() => (document.getElementById("typed") as HTMLInputElement | null)?.focus(), 50);
      return;
    }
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
        language: settings.sttLanguage,
        customers: getState().customers.map((c) => c.name),
        mockTranscript,
      });
      await handleUtterance(r.text, "voice", { language: r.language, engine: r.engine });
    } catch (e) {
      const msg = e instanceof SttError || e instanceof MicError ? e.message : "Transcription failed. Dobara boliye ya type karein.";
      if (e instanceof SttError && ["network", "quota", "not_configured", "engine"].includes(e.code)) setShowType(true);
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
    if (["confirming", "clarifying", "reminder_review", "claim_review", "done", "error", "undo_review", "new_customer", "summary", "bulk_reminders", "statement"].includes(p.name) && window.innerWidth < 1024)
      setTimeout(() => cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }, [p.name]);
  // while answering by voice, keep the question card on screen
  const v: Phase = (p.name === "listening" || p.name === "transcribing") && flow.awaiting ? flow.awaiting : p;
  const answerMic = (
    <button type="button" onClick={onMic} disabled={p.name === "transcribing" || p.name === "understanding" || offline} className={`mx-auto mt-4 flex min-h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold transition disabled:opacity-50 ${p.name === "listening" ? "bg-rose text-white" : "bg-mint text-forest hover:bg-mint/70"}`} data-testid="answer-mic">
      <Mic className="h-4 w-4" /> {p.name === "listening" ? t("Rokein", "Stop") : p.name === "transcribing" ? t("Likh rahi hoon…", "Transcribing…") : t("Bolkar jawab dein", "Answer by voice")}
    </button>
  );
  const visual: MicVisual = offline ? "offline" : p.name === "listening" ? "listening" : p.name === "transcribing" || p.name === "understanding" ? "processing" : "idle";
  const replyCustomer = replyFor ? data.customers.find((c) => c.id === replyFor) : null;
  const answeringNow = answeringPhase(flow);

  const statusLine =
    p.name === "listening"
      ? replyCustomer ? `${t("Grahak bol rahe hain…", "Recording")} ${replyCustomer.name} · Recording` : t("Sun rahi hoon… boliye", "Listening… speak now")
      : p.name === "transcribing"
        ? t("Likh rahi hoon…", "Transcribing…")
        : p.name === "understanding"
          ? t("Samajh rahi hoon…", "Understanding…")
          : offline
            ? t("Offline — type karein", "Offline — please type")
            : answeringNow
              ? t("Jawab dene ke liye mic dabayein", "Tap the mic to answer")
              : voiceMissing ? "Voice key not set · Abhi type karein"
                : replyCustomer ? t(`Mic dabakar ${replyCustomer.name} ka jawab record karein`, `Tap to record ${replyCustomer.name}'s reply`) : t("Mic dabayein aur boliye", "Tap & speak");

  const btnYes = "flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-forest px-3 text-[17px] font-bold text-ivory hover:bg-forest-2 sm:text-[18px]";
  const btnNo = "flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-forest/20 px-3 text-[17px] font-bold text-ink hover:bg-cream sm:text-[18px]";
  const settingsUpi = hydrated && isValidUpiId(settings.upiId);

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
      <section className="flex flex-col items-center" aria-label="Voice assistant">
        <EngineChip health={health} offline={offline} />

        {!hydrated ? (
          <div className="mt-4 w-full max-w-md"><div className="skeleton h-24 rounded-3xl" /></div>
        ) : data.customers.length === 0 && !data.seeded ? (
          <div className="card rise mt-5 w-full max-w-md p-5 text-center">
            <p className="text-[17px] font-semibold text-ink">{t("Khata khaali hai", "Your khata is empty")}</p>
            <p className="mt-1 text-[15px] text-muted">{t("Boliye “Sharma ji ka 200 udhaar likho” — ya demo data load karein.", "Say “Sharma ji ka 200 udhaar likho”, or load demo data.")}</p>
            <button onClick={() => actions.seedDemo()} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-mint px-5 text-[15px] font-bold text-forest hover:bg-mint/70" data-testid="seed-demo">
              <Sparkles className="h-4 w-4" /> {t("Demo data load karein", "Load demo")}
            </button>
          </div>
        ) : null}

        {replyCustomer && (
          <div className="mt-4 flex items-center gap-2 rounded-full border border-amber/40 bg-amber-soft px-4 py-2 text-[15px] text-ink" data-testid="reply-mode">
            <UserRound className="h-4 w-4" /> {t("Grahak ka jawab", "Customer reply")} · <b>{replyCustomer.name}</b>
            <button onClick={() => setReplyFor(null)} className="ml-1 flex h-9 w-9 items-center justify-center rounded-full hover:bg-amber/20" aria-label="Exit customer reply mode"><X className="h-4 w-4" /></button>
          </div>
        )}

        <h1 className="mt-7 text-center font-serif text-[42px] leading-[1.04] text-forest md:text-[56px]">
          {replyCustomer ? <>Grahak ka <em className="text-leaf">jawab</em></> : <>Bolo, khata <em className="text-leaf">likh gaya.</em></>}
        </h1>
        <p className="mt-3 min-h-7 text-center text-[17px] font-medium text-muted" aria-live="polite" data-testid="status-line">{statusLine}</p>

        <div className="mt-3">
          <MicButton state={visual} onPress={onMic} label={offline ? "Offline — type instead" : p.name === "listening" ? "Stop recording" : "Start speaking"} />
        </div>
        <Waveform analyser={analyser} active={p.name === "listening"} />

        {voiceMissing && !offline && (
          <div className={`mt-3 w-full max-w-md rounded-2xl border px-4 py-3 text-[15px] text-ink ${keyNudge ? "border-amber/60 bg-amber-soft" : "border-forest/10 bg-cream/80"}`} role="status" data-testid="no-voice-key">
            <div className="flex items-start gap-2">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-ink" />
              <span>
                <b>Voice key not set</b> — add <code className="rounded bg-white/70 px-1">GEMINI_API_KEY</code> (free at{" "}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="underline">aistudio.google.com/apikey</a>). You can type meanwhile.
              </span>
            </div>
          </div>
        )}

        {/* typing fallback */}
        <div className="mt-4 w-full max-w-md">
          {showType || !hydrated ? null : (
            <button onClick={() => setShowType(true)} className="mx-auto flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold text-muted hover:bg-mint/60" data-testid="show-type">
              <Keyboard className="h-4 w-4" /> {t("Type karein", "Type instead")}
            </button>
          )}
          {showType && (
            <form
              onSubmit={(e) => { e.preventDefault(); const tx = typed; setTyped(""); void handleUtterance(tx, "typed"); }}
              className="flex items-center gap-2 rounded-full border border-forest/15 bg-white p-1.5 pl-5 shadow-[var(--shadow-card)] focus-within:border-leaf"
            >
              <label htmlFor="typed" className="sr-only">Type a command</label>
              <input id="typed" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={answeringNow ? "haan / nahi / jawab…" : "Sharma ji ka 200 udhaar…"} className="min-h-11 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted/75" data-testid="typed-input" autoComplete="off" />
              <button type="submit" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest text-ivory" aria-label="Send" data-testid="typed-send"><Send className="h-4 w-4" /></button>
            </form>
          )}
        </div>

        {!answeringNow && p.name !== "listening" && hydrated && data.customers.length > 0 && (
          <div className="mt-5 w-full max-w-lg" aria-label="Try saying">
            <div className="kicker mb-2 text-center text-muted">{t("Aise boliye", "Try saying")}</div>
            <div className="flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => handleUtterance(ex, "typed")} className="min-h-10 rounded-full border border-forest/12 bg-paper px-3.5 text-[14px] font-medium text-ink/85 transition hover:-translate-y-px hover:border-leaf hover:bg-mint-2">
                  &ldquo;{ex}&rdquo;
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* conversation + action cards */}
      <section className="flex min-w-0 flex-col gap-4" aria-label="Conversation">
        <div className="order-2 flex flex-col gap-2.5" aria-live="polite">
          {bubbles.length === 0 && (
            <div className="card p-6 text-[16px] text-muted">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-mint text-forest"><HandHeart className="h-5 w-5" aria-hidden /></span>
                <p className="min-w-0 font-serif text-[26px] leading-tight text-forest" data-testid="greeting">Namaste{hydrated ? `, ${settings.shopName}` : ""}</p>
              </div>
              <p className="mt-3 text-ink/85">Main aapka khata sambhaalti hoon. Udhaar likhwaiye, baaki poochiye, aaj ka hisaab suniye, ya kisi grahak ko pyaar se yaad dilwaiye.</p>
              <p className="mt-1.5 text-[14.5px]">I record credit, read balances, undo mistakes and send polite reminders with a UPI link — every entry is confirmed by you first.</p>
            </div>
          )}
          <AnimatePresence initial={false}>
            {bubbles.map((b, i) => (
              <motion.div key={b.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className={`${i < bubbles.length - 4 ? "hidden" : "flex"} ${b.who === "vaani" ? "justify-start" : "justify-end"}`}>
                <div className={`max-w-[88%] rounded-[22px] px-4 py-3 text-[16.5px] leading-snug ${b.who === "vaani" ? "rounded-bl-md bg-paper text-ink shadow-[var(--shadow-card)] ring-1 ring-forest/5" : b.who === "customer" ? "rounded-br-md bg-amber-soft text-ink" : "rounded-br-md bg-forest text-ivory"}`} data-testid={`bubble-${b.who}`}>
                  {b.who !== "vaani" && (
                    <div className={`mb-1 flex flex-wrap items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide ${b.who === "you" ? "text-mint/85" : "text-muted"}`}>
                      {b.who === "customer" ? t("Grahak", "Customer") : t("Aap", "You")}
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
          <motion.div ref={cardRef} className="order-1 scroll-mt-24" key={v.name + (v.name === "reminder_review" ? v.draft.length : "")} initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
            {v.name === "understanding" && (
              <div className="card flex items-center gap-3 p-5 text-muted" data-testid="thinking-card">
                <span className="dot-bounce text-2xl text-leaf"><span>•</span><span>•</span><span>•</span></span> {t("Samajh rahi hoon…", "Understanding…")}
                <div className="ml-auto hidden w-32 flex-col gap-2 sm:flex"><div className="skeleton h-3" /><div className="skeleton h-3 w-2/3" /></div>
              </div>
            )}

            {v.name === "confirming" && (
              <div className="card overflow-hidden" data-testid="confirm-card">
                <div className={`kicker flex flex-wrap items-center gap-2 px-5 py-2.5 ${v.decision.intent === "add_credit" ? "bg-mint text-forest" : "bg-amber-soft text-amber-ink"}`}>
                  {v.decision.intent === "add_credit" ? t("Udhaar", "Add credit") : t("Payment jama", "Record payment")} {v.decision.newCustomer && <span>· {t("Naya grahak", "New customer")}</span>}
                </div>
                <div className="p-5 md:p-6">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[16px] font-semibold text-muted">{v.decision.customerName}</div>
                      <div className="money text-[52px] leading-none text-forest" data-testid="confirm-amount">{formatINR(v.decision.amountPaise)}</div>
                      {v.decision.dueDate && <div className="mt-2"><DueChip date={v.decision.dueDate} t={t} /></div>}
                    </div>
                    {v.decision.customerId && (
                      <div className="text-right text-[14px] text-muted">
                        {t("Abhi baaki", "Balance now")}<br />
                        <b className="money text-ink">{formatINR(balanceOf(data.transactions, v.decision.customerId))}</b> → <b className="money text-forest">{formatINR(balanceOf(data.transactions, v.decision.customerId) + (v.decision.intent === "add_credit" ? 1 : -1) * v.decision.amountPaise)}</b>
                      </div>
                    )}
                  </div>
                  <p className="mt-4 text-[18px] leading-snug text-ink">{v.decision.warning ? v.decision.prompt.replace(` ${v.decision.warning}`, "") : v.decision.prompt}</p>
                  {v.decision.warning && (
                    <p className="mt-3 flex items-start gap-2 rounded-2xl border border-amber/40 bg-amber-soft p-3 text-[15px] text-ink" data-testid="limit-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-ink" /> {v.decision.warning}</p>
                  )}
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <button onClick={() => handleUtterance("haan", "typed")} className={btnYes} data-testid="confirm-yes"><Check className="h-5 w-5" /> {t("Haan", "Yes")}</button>
                    <button onClick={() => handleUtterance("nahi", "typed")} className={btnNo} data-testid="confirm-no"><X className="h-5 w-5" /> {t("Nahi", "No")}</button>
                  </div>
                  {answerMic}
                </div>
              </div>
            )}

            {v.name === "clarifying" && (
              <div className="card border-amber/40 p-5 md:p-6" data-testid="clarify-card">
                <div className="kicker flex items-center gap-2 text-amber-ink"><AlertTriangle className="h-4 w-4" /> {t("Pakka karna hai", "Please clarify")}</div>
                <p className="mt-2 font-serif text-[30px] leading-tight text-forest">{v.question}</p>
                {v.options.length > 0 && (
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    {v.options.map((o) => (
                      <button key={o.value} onClick={() => handleUtterance(o.value, "typed", { display: o.label })} className="money min-h-14 rounded-2xl border-2 border-forest/15 bg-white px-4 text-[19px] text-forest hover:border-leaf hover:bg-mint-2" data-testid="clarify-option">{o.label}</button>
                    ))}
                  </div>
                )}
                {answerMic}
              </div>
            )}

            {v.name === "reminder_review" && (() => {
              const c = data.customers.find((x) => x.id === v.customerId);
              const link = c ? upiFor(c.id) : null;
              return (
                <div className="card overflow-hidden" data-testid="reminder-card">
                  <div className="kicker flex items-center justify-between gap-2 bg-mint px-5 py-2.5 text-forest">
                    <span className="truncate">Reminder · {LANGUAGES[v.lang].label} · {v.tone === "warm" ? "Warm" : v.tone === "short" ? "Short" : "Extra polite"}</span>
                    <span className="shrink-0 normal-case tracking-normal">{c?.name}</span>
                  </div>
                  <div className="p-5 md:p-6">
                    <div className="relative rounded-2xl rounded-tl-md bg-[#e7f3e0] p-4 text-[16.5px] leading-relaxed text-ink" data-testid="reminder-text">{v.draft}</div>
                    {link ? (
                      <div className="mt-2 flex items-start gap-2 rounded-xl bg-paper px-3 py-2 text-[13.5px] text-muted ring-1 ring-forest/10" data-testid="reminder-upi">
                        <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-forest" /> <span className="min-w-0 break-all">{t("UPI pay link:", "UPI pay link:")} <span className="text-ink">{link}</span></span>
                      </div>
                    ) : hydrated && !settingsUpi ? (
                      <Link href="/app/settings#upi" className="mt-2 flex items-center gap-2 rounded-xl bg-amber-soft px-3 py-2 text-[14px] font-semibold text-amber-ink ring-1 ring-amber/30" data-testid="reminder-add-upi">
                        <QrCode className="h-4 w-4" /> {t("UPI ID jodein — reminder mein pay link aayega", "Add your UPI ID to include a pay link", true)} <ArrowRight className="ml-auto h-4 w-4" />
                      </Link>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(["hi", "bho", "mr", "ta", "en"] as LangCode[]).map((l) => (
                        <button key={l} onClick={() => handleUtterance(`${LANGUAGES[l].label} mein`, "typed")} className={`min-h-10 rounded-full px-3.5 text-[15px] font-semibold ${l === v.lang ? "bg-forest text-ivory" : "border border-forest/15 bg-white text-ink hover:bg-mint-2"}`}>{LANGUAGES[l].native}</button>
                      ))}
                      <button onClick={() => handleUtterance("thoda chhota karo", "typed")} className="min-h-10 rounded-full border border-forest/15 bg-white px-3.5 text-[15px] font-semibold hover:bg-mint-2">{t("Chhota", "Shorter")}</button>
                      <button onClick={() => handleUtterance("aur politely likho", "typed")} className="min-h-10 rounded-full border border-forest/15 bg-white px-3.5 text-[15px] font-semibold hover:bg-mint-2">{t("Aur vinamra", "More polite")}</button>
                      <button onClick={() => speak(v.draft, v.lang, ttsServer)} className="flex min-h-10 items-center gap-1 rounded-full border border-forest/15 bg-white px-3.5 text-[15px] font-semibold hover:bg-mint-2"><Volume2 className="h-4 w-4" /> {t("Suniye", "Listen")}</button>
                    </div>
                    <form onSubmit={(e) => { e.preventDefault(); if (editText.trim()) { const x = editText; setEditText(""); void handleUtterance(x, "typed"); } }} className="mt-3">
                      <label htmlFor="edit" className="sr-only">Edit instruction</label>
                      <input id="edit" value={editText} onChange={(e) => setEditText(e.target.value)} placeholder="Badlav: '5 tarikh tak', 'Marathi mein'…" className="min-h-12 w-full rounded-xl border border-forest/15 bg-white px-3 text-[16px] outline-none focus:border-leaf" />
                    </form>
                    <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                      <button onClick={() => sendReminder(v, "whatsapp_link")} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-whatsapp text-[17px] font-bold text-white hover:brightness-110" data-testid="send-whatsapp"><MessageCircle className="h-5 w-5" /> {t("WhatsApp par bhejo", "Send on WhatsApp", true)}</button>
                      <button onClick={() => handleUtterance("haan bhej do", "typed")} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-forest text-[17px] font-bold text-ivory hover:bg-forest-2" data-testid="approve-reminder"><Check className="h-5 w-5" /> {t("Haan, bhejo", "Approve", true)}</button>
                    </div>
                    <p className="mt-2 text-center text-[13px] text-muted">&ldquo;Haan&rdquo; = simulated delivery log (no SMS API keys). WhatsApp opens a real chat with the message prefilled.</p>
                    {answerMic}
                    <button onClick={() => handleUtterance("nahi", "typed")} className="mx-auto mt-1 flex min-h-11 items-center px-4 text-[15px] text-muted underline-offset-4 hover:underline">{t("Rehne do", "Cancel")}</button>
                  </div>
                </div>
              );
            })()}

            {v.name === "claim_review" && (() => {
              const c = data.customers.find((x) => x.id === v.claim.customerId);
              return (
                <div className="card overflow-hidden border-amber/50" data-testid="claim-card">
                  <div className="kicker bg-amber-soft px-5 py-2.5 text-amber-ink">{t("Payment claim · verify karein", "Payment claim · pending verification")}</div>
                  <div className="p-5 md:p-6">
                    <p className="text-[16px] text-muted">{c?.name} ne kaha: <i>&ldquo;{v.claim.transcript}&rdquo;</i></p>
                    <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-2xl bg-cream p-3"><dt className="text-[12.5px] font-semibold text-muted">{t("Pichhla", "Previous")}</dt><dd className="money text-[22px] text-ink sm:text-[26px]">{formatINR(v.claim.previousBalancePaise)}</dd></div>
                      <div className="rounded-2xl bg-amber-soft p-3"><dt className="text-[12.5px] font-semibold text-muted">Claim</dt><dd className="money text-[22px] text-ink sm:text-[26px]" data-testid="claim-amount">−{formatINR(v.claim.amountPaise)}</dd></div>
                      <div className="rounded-2xl bg-mint p-3"><dt className="text-[12.5px] font-semibold text-muted">{t("Naya", "Proposed")}</dt><dd className="money text-[22px] text-forest sm:text-[26px]" data-testid="claim-proposed">{formatINR(v.claim.proposedBalancePaise)}</dd></div>
                    </dl>
                    <p className="mt-4 text-[17px] text-ink">Kya aapko {formatINR(v.claim.amountPaise)} mil gaye? Verify karne par hi khata badlega.</p>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <button onClick={() => handleUtterance("haan", "typed")} className={btnYes} data-testid="verify-claim"><Check className="h-5 w-5" /> {t("Haan, mil gaye", "Yes, received", true)}</button>
                      <button onClick={() => handleUtterance("nahi", "typed")} className={btnNo} data-testid="reject-claim"><X className="h-5 w-5" /> {t("Nahi mile", "Not received", true)}</button>
                    </div>
                    {answerMic}
                  </div>
                </div>
              );
            })()}

            {v.name === "undo_review" && (
              <UndoCard tx={v.tx} name={v.customerName} balancePaise={balanceOf(data.transactions, v.tx.customerId)} t={t} onYes={() => handleUtterance("haan", "typed")} onNo={() => handleUtterance("nahi", "typed")} mic={answerMic} />
            )}

            {v.name === "new_customer" && (
              <NewCustomerCard name={v.customerName} phone={v.phone} lang={v.lang} amountPaise={v.pending.amountPaise} t={t}
                onChange={(x) => dispatch({ type: "NEW_CUSTOMER_UPDATE", ...x })}
                onYes={() => void createCustomer(v)} onNo={() => handleUtterance("nahi", "typed")} mic={answerMic} />
            )}

            {v.name === "summary" && <SummaryCard s={v.summary} t={t} onSpeak={() => speak(summarySpeechFor(v.summary), settings.shopkeeperLang, ttsServer)} />}

            {v.name === "bulk_reminders" && (() => {
              const rows = bulkRows(v.customerIds);
              return <BulkCard rows={rows} sent={bulkSent} sending={bulkSending} t={t} onWhatsApp={sendBulkWhatsApp} onSendAll={() => void sendBulkAll(rows)} onDone={() => dispatch({ type: "INFO", message: `${Object.keys(bulkSent).length} reminder bheje gaye.` })} mic={answerMic} />;
            })()}

            {v.name === "statement" && (() => {
              const c = data.customers.find((x) => x.id === v.customerId);
              if (!c) return null;
              const link = upiFor(c.id);
              const text = statementText(c, data.transactions, settings.shopName, { upiLine: link ? upiFooter(c.language, link) : undefined });
              return (
                <StatementCard customer={c} text={text} t={t}
                  onWhatsApp={() => { actions.logDelivery(makeDelivery(c.id, text, c.language, "whatsapp_link")); window.open(whatsappLink(text, c.phone), "_blank", "noopener"); toast(t("WhatsApp khul gaya", "Opened WhatsApp")); }}
                  onCopy={() => { void navigator.clipboard?.writeText(text).then(() => toast(t("Statement copy ho gaya", "Statement copied"))).catch(() => toast("Copy failed", "error")); }} />
              );
            })()}

            {(v.name === "done" || v.name === "error") && (
              <div className={`card flex flex-col gap-3 p-5 ${v.name === "error" ? "border-rose/40 bg-rose-soft/60" : v.tone === "success" ? "border-leaf/30 bg-mint-2" : ""}`} data-testid={v.name === "error" ? "error-card" : "result-card"} role={v.name === "error" ? "alert" : "status"}>
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${v.name === "error" ? "bg-rose text-white" : "bg-forest text-ivory"}`}>{v.name === "error" ? (offline ? <WifiOff className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />) : <Check className="h-5 w-5" />}</span>
                  <p className="text-[17.5px] leading-snug text-ink">{v.message}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {v.name === "error" && !offline && (
                    <button onClick={onMic} className="flex min-h-11 items-center gap-2 rounded-full bg-forest px-4 text-[15px] font-semibold text-ivory"><RotateCcw className="h-4 w-4" /> {t("Dobara boliye", "Retry")}</button>
                  )}
                  {v.name === "error" && !showType && (
                    <button onClick={() => setShowType(true)} className="flex min-h-11 items-center gap-2 rounded-full border border-forest/20 px-4 text-[15px] font-semibold"><Keyboard className="h-4 w-4" /> {t("Type karein", "Type instead")}</button>
                  )}
                  {lastReminderFor && v.name === "done" && !replyFor && (
                    <button onClick={() => { setReplyFor(lastReminderFor); dispatch({ type: "RESET" }); }} className="flex min-h-11 items-center gap-2 rounded-full bg-amber-soft px-4 text-[15px] font-semibold text-ink ring-1 ring-amber/40" data-testid="record-customer-reply">
                      <UserRound className="h-4 w-4" /> {t("Grahak ka jawab record karein", "Record customer reply")}
                    </button>
                  )}
                  <Link href="/app/dashboard" className="flex min-h-11 items-center gap-1 rounded-full px-3 text-[15px] font-semibold text-forest hover:bg-mint/60">{t("Khata dekhein", "Open khata")} <ArrowRight className="h-4 w-4" /></Link>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>
    </div>
  );
}

function summarySpeechFor(s: Parameters<typeof summarySpeech>[0]) {
  return summarySpeech(s);
}

function EngineChip({ health, offline }: { health: ReturnType<typeof useHealth>["health"]; offline: boolean }) {
  if (offline)
    return (
      <div className="flex items-center gap-2 whitespace-nowrap rounded-full bg-rose-soft px-4 py-2 text-[14px] font-semibold text-ink" role="alert" data-testid="engine-chip">
        <WifiOff className="h-4 w-4 text-rose" /> Offline · typing + local rules work
      </div>
    );
  const tag = !health ? "…" : health.stt.engine === "gemini" ? "Google" : health.stt.engine === "mock" ? "Test" : health.stt.configured ? "Whisper" : "No key";
  const label = !health ? "Checking voice…" : health.stt.engine === "gemini" ? "Gemini speech-to-text" : health.stt.engine === "mock" ? "Mocked speech" : health.stt.configured ? "Whisper speech-to-text" : "Voice key not set · typing works";
  return (
    <Link href="/app/settings" className="inline-flex max-w-full items-center gap-2 whitespace-nowrap rounded-full border border-forest/12 bg-paper py-1.5 pl-1.5 pr-4 text-[14px] font-medium text-ink/85 shadow-[var(--shadow-card)] hover:bg-mint-2" data-testid="engine-chip" title={health?.stt.label}>
      <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${health && !health.stt.configured ? "bg-amber-soft text-amber-ink" : "bg-mint text-forest"}`}>{tag}</span>
      {label}
    </Link>
  );
}
