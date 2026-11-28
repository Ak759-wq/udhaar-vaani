import { describe, it, expect } from "vitest";
import { ruleUnderstand, yesNo, ruleIntent, detectLang } from "@/lib/nlu/rules";
import { decide, applyClarification, emptyNlu } from "@/lib/nlu/validate";
import { coerceNlu } from "@/lib/nlu/schema";
import { similarity, findCustomerInText, transliterate } from "@/lib/nlu/names";
import { makeTx, type Customer } from "@/lib/ledger";

const customers: Customer[] = [
  { id: "c1", name: "Sharma ji", language: "hi", createdAt: "2026-11-01T00:00:00Z" },
  { id: "c2", name: "Ramesh ji", language: "hi", createdAt: "2026-11-01T00:00:00Z" },
  { id: "c3", name: "Gupta aunty", language: "bho", createdAt: "2026-11-01T00:00:00Z" },
  { id: "c4", name: "Murugan anna", language: "ta", createdAt: "2026-11-01T00:00:00Z" },
  { id: "c5", name: "Patil kaka", language: "mr", createdAt: "2026-11-01T00:00:00Z" },
];
const txs = [makeTx({ customerId: "c1", type: "credit", amountPaise: 240000, source: "seed" })];
const ctx = { customers, txs, mode: "shopkeeper" as const };

describe("rule NLU", () => {
  it("intents", () => {
    expect(ruleIntent("Sharma ji ka do hazaar chaar sau udhaar hai")).toBe("add_credit");
    expect(ruleIntent("Ramesh ji ka kitna baaki hai?")).toBe("check_balance");
    expect(ruleIntent("Sharma ji ko yaad dila do")).toBe("send_reminder");
    expect(ruleIntent("Gupta aunty ne 500 jama kiye")).toBe("record_payment");
    expect(ruleIntent("Maine aath sau rupaye de diye", "customer")).toBe("customer_payment_claim");
    expect(ruleIntent("शर्मा जी का दो सौ उधार लिखो")).toBe("add_credit");
  });
  it("yes / no", () => {
    for (const y of ["haan", "Haan ji", "theek hai", "haan bhej do", "हाँ", "ok", "ho"]) expect(yesNo(y)).toBe("confirm");
    for (const n of ["nahi", "Nahin rehne do", "नहीं", "no", "cancel"]) expect(yesNo(n)).toBe("deny");
    expect(yesNo("Sharma ji ka 500 likho")).toBeNull();
  });
  it("languages", () => {
    expect(detectLang("நன்றி")).toBe("ta");
    expect(detectLang("Sharma ji ka kitna baaki hai")).toBe("hi");
    expect(detectLang("किती बाकी आहे")).toBe("mr");
  });
  it("names: fuzzy + devanagari", () => {
    expect(similarity("Sharmaji", "Sharma ji")).toBe(1);
    expect(similarity("Shrama ji", "Sharma ji")).toBeGreaterThan(0.6);
    expect(transliterate("शर्मा")).toBe("sharma");
    expect(findCustomerInText("शर्मा जी का दो सौ उधार", customers)?.item.id).toBe("c1");
    expect(findCustomerInText("murugan anna kitna", customers)?.item.id).toBe("c4");
  });
});

describe("decide (validation)", () => {
  it("add credit -> spoken confirmation", () => {
    const d = decide(ruleUnderstand("Sharma ji ka do hazaar chaar sau udhaar hai", customers), "Sharma ji ka do hazaar chaar sau udhaar hai", ctx);
    expect(d).toMatchObject({ kind: "confirm", intent: "add_credit", customerId: "c1", amountPaise: 240000, prompt: "Sharma ji ke khate mein ₹2,400 jod doon?" });
  });
  it("balance", () => {
    const d = decide(ruleUnderstand("Sharma ji ka kitna baaki hai", customers), "Sharma ji ka kitna baaki hai", ctx);
    expect(d).toMatchObject({ kind: "balance", balancePaise: 240000, speech: "Sharma ji ka ₹2,400 baaki hai." });
  });
  it("reminder", () => {
    const t = "Sharma ji ko yaad dila do";
    expect(decide(ruleUnderstand(t, customers), t, ctx)).toMatchObject({ kind: "reminder", customerId: "c1" });
  });
  it("asks on '800 ya 1800'", () => {
    const t = "Sharma ji ka 800 ya 1800 likho";
    const d = decide(ruleUnderstand(t, customers), t, ctx);
    expect(d).toMatchObject({ kind: "clarify", reason: "amount_choice", question: "Aapne ₹800 kaha ya ₹1,800?" });
    if (d.kind !== "clarify") throw new Error();
    expect(d.options.map((o) => o.value)).toEqual(["paise:80000", "paise:180000"]);
    const r = applyClarification(d.reason, d.pending, "1800", ctx); // typed digits = rupees
    expect(applyClarification(d.reason, d.pending, "paise:80000", ctx).pending.amountPaise).toBe(80000);
    const r2 = applyClarification(d.reason, d.pending, "atharah sau", ctx);
    expect(r2.pending.amountPaise).toBe(180000);
    expect(r.pending.amountPaise).toBe(180000);
    const d2 = decide(emptyNlu(), r2.transcript, ctx, r2.pending);
    expect(d2).toMatchObject({ kind: "confirm", amountPaise: 180000, customerId: "c1" });
  });
  it("cross-checks AI amount vs parser and asks on mismatch", () => {
    const t = "Sharma ji ka aath sau udhaar";
    const ai = { ...coerceNlu({ intent: "add_credit", customer: "Sharma ji", amount: 1800, confidence: 0.9 }), engine: "openai" as const };
    expect(decide(ai, t, ctx)).toMatchObject({ kind: "clarify", reason: "amount_choice", question: "Aapne ₹800 kaha ya ₹1,800?" });
  });
  it("never guesses a missing amount", () => {
    const t = "Sharma ji ka udhaar likh do";
    expect(decide(ruleUnderstand(t, customers), t, ctx)).toMatchObject({ kind: "clarify", reason: "amount", question: "Kripya amount ek baar dobara batayein." });
  });
  it("rejects low-confidence AI amount without parser support", () => {
    const ai = { ...coerceNlu({ intent: "add_credit", customer: "Sharma ji", amount: 500, confidence: 0.4 }), engine: "groq" as never };
    expect(decide(ai, "Sharma ji ka kuch udhaar", ctx)).toMatchObject({ kind: "clarify", reason: "amount" });
  });
  it("asks 'Kya aap Sharma ji ki baat kar rahe hain?' on a near match", () => {
    const t = "Sarmaa ka 200 udhaar";
    const d = decide(ruleUnderstand(t, customers), t, ctx);
    expect(d).toMatchObject({ kind: "clarify", reason: "customer_choice", question: "Kya aap Sharma ji ki baat kar rahe hain?" });
    if (d.kind !== "clarify") throw new Error();
    const r = applyClarification("customer_choice", d.pending, "haan", ctx);
    expect(decide(emptyNlu(), r.transcript, ctx, r.pending)).toMatchObject({ kind: "confirm", customerId: "c1", amountPaise: 20000 });
  });
  it("new customer on credit", () => {
    const t = "Verma ji ka 300 udhaar likho";
    expect(decide(ruleUnderstand(t, customers), t, ctx)).toMatchObject({ kind: "confirm", newCustomer: true, customerName: "Verma ji", amountPaise: 30000 });
  });
  it("customer voice claim -> pending claim, never auto-accepted", () => {
    const t = "Maine aath sau rupaye de diye";
    const d = decide(ruleUnderstand(t, customers, "customer"), t, { ...ctx, mode: "customer", customerId: "c1" });
    expect(d).toMatchObject({ kind: "claim", customerId: "c1", amountPaise: 80000 });
  });
  it("coerceNlu sanitises junk", () => {
    expect(coerceNlu({ intent: "hack", amount: -3, confidence: 7 })).toMatchObject({ intent: "unknown", amount: null, confidence: 1 });
  });
});
