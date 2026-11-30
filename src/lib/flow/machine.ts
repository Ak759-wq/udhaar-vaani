/**
 * Conversation flow state machine: SPEAK -> UNDERSTAND -> CONFIRM -> SAVE -> SPEAK BACK.
 * Pure reducer, no side effects, unit tested. The UI performs effects based on the phase.
 */
import type { Decision, Pending, ClarifyReason } from "../nlu/validate";
import type { DailySummary, LangCode, PaymentClaim, Transaction } from "../ledger";
import type { Tone } from "../reminders";

export type Phase =
  | { name: "idle" }
  | { name: "listening"; mode: Mode }
  | { name: "transcribing"; mode: Mode }
  | { name: "understanding"; transcript: string; mode: Mode }
  | { name: "clarifying"; reason: ClarifyReason; question: string; options: { label: string; value: string }[]; pending: Pending }
  | { name: "confirming"; decision: Extract<Decision, { kind: "confirm" }> }
  | { name: "reminder_review"; customerId: string; draft: string; lang: LangCode; tone: Tone; dueDate?: string }
  | { name: "claim_review"; claim: PaymentClaim }
  | { name: "undo_review"; tx: Transaction; customerName: string }
  | { name: "new_customer"; customerName: string; phone?: string; lang: LangCode; pending: Pending }
  | { name: "summary"; summary: DailySummary }
  | { name: "bulk_reminders"; customerIds: string[] }
  | { name: "statement"; customerId: string }
  | { name: "done"; message: string; tone: "success" | "info" }
  | { name: "error"; message: string; recoverable: boolean };

export type Mode = "command" | "answer" | "customer";

export type FlowEvent =
  | { type: "START_LISTENING"; mode?: Mode }
  | { type: "STOP_LISTENING" }
  | { type: "TRANSCRIBED"; text: string }
  | { type: "DECIDED"; decision: Decision; defaultLang?: LangCode }
  | { type: "REMINDER_DRAFT"; customerId: string; draft: string; lang: LangCode; tone: Tone; dueDate?: string }
  | { type: "CLAIM"; claim: PaymentClaim }
  | { type: "NEW_CUSTOMER_UPDATE"; phone?: string; lang?: LangCode; customerName?: string }
  | { type: "CONFIRM" }
  | { type: "DENY" }
  | { type: "SAVED"; message: string }
  | { type: "INFO"; message: string }
  | { type: "ERROR"; message: string; recoverable?: boolean }
  | { type: "RESET" };

export interface FlowState {
  phase: Phase;
  /** phase that a spoken answer belongs to (confirm/clarify/review) while we listen/transcribe */
  awaiting: Phase | null;
  lastTranscript: string | null;
}

export const initialFlow: FlowState = { phase: { name: "idle" }, awaiting: null, lastTranscript: null };

export const AWAITABLE: Phase["name"][] = ["confirming", "clarifying", "reminder_review", "claim_review", "undo_review", "new_customer", "bulk_reminders"];
const awaitable = (p: Phase) => AWAITABLE.includes(p.name);

export function flowReducer(s: FlowState, e: FlowEvent): FlowState {
  const p = s.phase;
  switch (e.type) {
    case "START_LISTENING": {
      if (p.name === "listening" || p.name === "transcribing" || p.name === "understanding") return s;
      const awaiting = awaitable(p) ? p : p.name === "error" ? s.awaiting : null;
      const mode: Mode = e.mode ?? (awaiting ? "answer" : "command");
      return { ...s, phase: { name: "listening", mode }, awaiting: mode === "customer" ? null : awaiting };
    }
    case "STOP_LISTENING":
      if (p.name !== "listening") return s;
      return { ...s, phase: { name: "transcribing", mode: p.mode } };
    case "TRANSCRIBED": {
      if (p.name !== "transcribing" && !awaitable(p) && !["idle", "done", "error", "summary", "statement"].includes(p.name)) return s;
      const mode: Mode = p.name === "transcribing" ? p.mode : awaitable(p) ? "answer" : "command";
      const awaiting = p.name === "transcribing" ? s.awaiting : awaitable(p) ? p : p.name === "error" ? s.awaiting : null;
      return { ...s, phase: { name: "understanding", transcript: e.text, mode }, awaiting, lastTranscript: e.text };
    }
    case "DECIDED": {
      const d = e.decision;
      const base = { ...s, awaiting: null };
      if (d.kind === "confirm") return { ...base, phase: { name: "confirming", decision: d } };
      if (d.kind === "clarify") return { ...base, phase: { name: "clarifying", reason: d.reason, question: d.question, options: d.options, pending: d.pending } };
      if (d.kind === "balance" || d.kind === "info") return { ...base, phase: { name: "done", message: d.speech, tone: "info" } };
      if (d.kind === "undo") return { ...base, phase: { name: "undo_review", tx: d.tx, customerName: d.customerName } };
      if (d.kind === "new_customer") return { ...base, phase: { name: "new_customer", customerName: d.name, lang: e.defaultLang ?? "hi", pending: d.pending } };
      if (d.kind === "summary") return { ...base, phase: { name: "summary", summary: d.summary } };
      if (d.kind === "bulk") return { ...base, phase: { name: "bulk_reminders", customerIds: d.customerIds } };
      if (d.kind === "statement") return { ...base, phase: { name: "statement", customerId: d.customerId } };
      return s; // reminder/claim need async work -> REMINDER_DRAFT / CLAIM
    }
    case "REMINDER_DRAFT":
      return { ...s, awaiting: null, phase: { name: "reminder_review", customerId: e.customerId, draft: e.draft, lang: e.lang, tone: e.tone, dueDate: e.dueDate } };
    case "CLAIM":
      return { ...s, awaiting: null, phase: { name: "claim_review", claim: e.claim } };
    case "NEW_CUSTOMER_UPDATE": {
      const nc = p.name === "new_customer" ? p : s.awaiting?.name === "new_customer" ? s.awaiting : null;
      if (!nc) return s;
      const next: Phase = { ...nc, phone: e.phone ?? nc.phone, lang: e.lang ?? nc.lang, customerName: e.customerName ?? nc.customerName };
      return { ...s, awaiting: null, phase: next };
    }
    case "CONFIRM":
      // confirmation is executed by the UI (save); only valid from an awaitable phase
      if (!awaitable(p) && !(s.awaiting && awaitable(s.awaiting))) return s;
      return s;
    case "DENY":
      if (!awaitable(p) && !(s.awaiting && awaitable(s.awaiting))) return s;
      return { ...s, awaiting: null, phase: { name: "done", message: "Theek hai, kuch save nahi kiya. · Cancelled, nothing saved.", tone: "info" } };
    case "SAVED":
      return { ...s, awaiting: null, phase: { name: "done", message: e.message, tone: "success" } };
    case "INFO":
      return { ...s, awaiting: null, phase: { name: "done", message: e.message, tone: "info" } };
    case "ERROR": {
      // keep the question on screen when an answer attempt failed
      return { ...s, phase: { name: "error", message: e.message, recoverable: e.recoverable ?? true } };
    }
    case "RESET":
      return initialFlow;
  }
}

/** The phase whose question the current/next utterance answers. */
export function answeringPhase(s: FlowState): Phase | null {
  if (awaitable(s.phase)) return s.phase;
  return s.awaiting;
}
