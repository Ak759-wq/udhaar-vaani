import { describe, it, expect } from "vitest";
import { flowReducer, initialFlow, answeringPhase, type FlowState } from "@/lib/flow/machine";
import type { Decision } from "@/lib/nlu/validate";

const confirm: Decision = { kind: "confirm", intent: "add_credit", customerId: "c1", customerName: "Sharma ji", newCustomer: false, amountPaise: 240000, prompt: "Sharma ji ke khate mein ₹2,400 jod doon?" };
const run = (s: FlowState, ...es: Parameters<typeof flowReducer>[1][]) => es.reduce(flowReducer, s);

describe("flow state machine", () => {
  it("SPEAK -> UNDERSTAND -> CONFIRM -> SAVE", () => {
    let s = run(initialFlow, { type: "START_LISTENING" });
    expect(s.phase.name).toBe("listening");
    s = run(s, { type: "STOP_LISTENING" });
    expect(s.phase.name).toBe("transcribing");
    s = run(s, { type: "TRANSCRIBED", text: "Sharma ji ka do hazaar chaar sau udhaar hai" });
    expect(s.phase).toMatchObject({ name: "understanding", mode: "command" });
    s = run(s, { type: "DECIDED", decision: confirm });
    expect(s.phase.name).toBe("confirming");
    // spoken "haan": listening keeps the confirmation as the awaited phase
    s = run(s, { type: "START_LISTENING" }, { type: "STOP_LISTENING" });
    expect(s.phase).toMatchObject({ name: "transcribing", mode: "answer" });
    expect(answeringPhase(s)?.name).toBe("confirming");
    s = run(s, { type: "TRANSCRIBED", text: "haan" });
    expect(answeringPhase(s)?.name).toBe("confirming");
    s = run(s, { type: "SAVED", message: "Saved" });
    expect(s.phase).toMatchObject({ name: "done", tone: "success" });
    expect(s.awaiting).toBeNull();
  });
  it("DENY cancels without saving", () => {
    const s = run(initialFlow, { type: "TRANSCRIBED", text: "x" }, { type: "DECIDED", decision: confirm }, { type: "DENY" });
    expect(s.phase).toMatchObject({ name: "done", tone: "info" });
  });
  it("DENY outside a question is ignored", () => {
    expect(run(initialFlow, { type: "DENY" })).toBe(initialFlow);
  });
  it("ignores STOP when not listening and double START", () => {
    expect(run(initialFlow, { type: "STOP_LISTENING" })).toBe(initialFlow);
    const s = run(initialFlow, { type: "START_LISTENING" });
    expect(run(s, { type: "START_LISTENING" })).toBe(s);
  });
  it("error while answering keeps the question for retry", () => {
    let s = run(initialFlow, { type: "TRANSCRIBED", text: "x" }, { type: "DECIDED", decision: confirm }, { type: "START_LISTENING" }, { type: "STOP_LISTENING" });
    s = run(s, { type: "ERROR", message: "Network" });
    expect(s.phase.name).toBe("error");
    s = run(s, { type: "START_LISTENING" });
    expect(answeringPhase(s)?.name).toBe("confirming");
  });
  it("clarify, reminder and claim phases", () => {
    let s = run(initialFlow, { type: "TRANSCRIBED", text: "x" }, { type: "DECIDED", decision: { kind: "clarify", reason: "amount", question: "Kripya amount ek baar dobara batayein.", options: [], pending: {} } });
    expect(s.phase.name).toBe("clarifying");
    s = run(s, { type: "REMINDER_DRAFT", customerId: "c1", draft: "Namaste", lang: "hi", tone: "warm" });
    expect(s.phase.name).toBe("reminder_review");
    s = run(s, { type: "CLAIM", claim: { id: "k", customerId: "c1", amountPaise: 80000, previousBalancePaise: 240000, proposedBalancePaise: 160000, transcript: "", status: "pending", at: "" } });
    expect(s.phase.name).toBe("claim_review");
    expect(run(s, { type: "RESET" })).toEqual(initialFlow);
  });
});
