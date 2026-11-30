import { describe, it, expect } from "vitest";
import {
  activeTxs, ageing, balanceOf, creditLimitWarning, dailySummary, dashboardStats, isOverdue, lastUndoable, localDate, makeReversal, makeTx,
  summarySpeech, unpaidLots, LedgerError, type Customer, type Transaction,
} from "@/lib/ledger";
import { findDueDate, parseDueDate, parsePhone, stripDueDate } from "@/lib/nlu/dates";
import { ruleIntent, ruleUnderstand } from "@/lib/nlu/rules";
import { decide, emptyNlu, newCustomerName } from "@/lib/nlu/validate";
import { coerceNlu, INTENTS, buildNluSystemPrompt } from "@/lib/nlu/schema";
import { isValidUpiId, upiFooter, upiLink } from "@/lib/upi";
import { ledgerCsv, statementText } from "@/lib/statement";
import { flowReducer, initialFlow, answeringPhase } from "@/lib/flow/machine";
import { buildDemo, defaultSettings } from "@/lib/store";

const NOW = new Date(2026, 10, 30, 12, 0); // 30 Nov 2026, 12:00 local
const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h, 0).toISOString();
const cust = (id: string, name: string, extra: Partial<Customer> = {}): Customer => ({ id, name, language: "hi", createdAt: at(2026, 10, 1), ...extra });
const customers = [cust("c1", "Sharma ji", { phone: "919800000001" }), cust("c2", "Ramesh ji"), cust("c3", "Gupta aunty", { creditLimitPaise: 100000 })];
const tx = (customerId: string, type: "credit" | "payment", paise: number, iso: string, extra: Partial<Transaction> = {}) =>
  makeTx({ customerId, type, amountPaise: paise, source: "typed", at: iso, ...extra });

describe("undo = reversal entry (never deletion)", () => {
  const t1 = tx("c1", "credit", 240000, at(2026, 11, 30, 9));
  const t2 = tx("c2", "payment", 50000, at(2026, 11, 30, 11));
  const seed = tx("c1", "credit", 10000, at(2026, 11, 30, 11, ), { source: "seed" });
  it("finds the most recent non-seed entry", () => {
    expect(lastUndoable([t1, t2, seed])?.id).toBe(t2.id);
    expect(lastUndoable([seed])).toBeNull();
  });
  it("reverses with an opposite entry in integer paise and keeps the original", () => {
    const base = [makeTx({ customerId: "c2", type: "credit", amountPaise: 85000, source: "seed", at: at(2026, 11, 1) }), t2];
    const r = makeReversal(t2, base);
    expect(r).toMatchObject({ type: "credit", amountPaise: 50000, reversalOf: t2.id, source: "reversal" });
    const after = [...base, r];
    expect(after).toHaveLength(3);
    expect(balanceOf(after, "c2")).toBe(85000);
    expect(activeTxs(after).map((t) => t.id)).toEqual([base[0].id]);
    // next undo goes to the entry before, never the reversal itself
    expect(lastUndoable([t1, ...after])?.id).toBe(t1.id);
  });
  it("refuses double reversal and reversing a reversal", () => {
    const r = makeReversal(t1, [t1]);
    expect(() => makeReversal(t1, [t1, r])).toThrow(LedgerError);
    expect(() => makeReversal(r, [t1, r])).toThrow(LedgerError);
  });
  it("reversed pairs are excluded from monthly stats", () => {
    const r = makeReversal(t1, [t1]);
    const s = dashboardStats(customers, [t1, r], NOW);
    expect(s.creditThisMonthPaise).toBe(0);
    expect(s.collectedThisMonthPaise).toBe(0);
    expect(s.totalOutstandingPaise).toBe(0);
  });
});

describe("aaj ka hisaab (daily summary)", () => {
  const txs = [
    tx("c1", "credit", 240000, at(2026, 11, 30, 9)),
    tx("c2", "credit", 30000, at(2026, 11, 30, 10)),
    tx("c2", "payment", 10000, at(2026, 11, 30, 11)),
    tx("c3", "credit", 50000, at(2026, 11, 29, 18)), // yesterday
  ];
  it("totals today's udhaar and collections and lists top 3 dues", () => {
    const s = dailySummary(customers, txs, NOW);
    expect(s).toMatchObject({ date: "2026-11-30", givenTodayPaise: 270000, collectedTodayPaise: 10000, entriesToday: 3, totalOutstandingPaise: 310000, customersWithDues: 3 });
    expect(s.topDues.map((d) => d.name)).toEqual(["Sharma ji", "Gupta aunty", "Ramesh ji"]);
    expect(summarySpeech(s)).toContain("Aaj ₹2,700 udhaar diya aur ₹100 wapas mila");
    expect(summarySpeech(s)).toContain("Kul baaki ₹3,100");
  });
  it("ignores undone entries and says so when nothing happened today", () => {
    const r = makeReversal(txs[0], txs);
    expect(dailySummary(customers, [...txs, r], NOW).givenTodayPaise).toBe(30000);
    const empty = dailySummary(customers, [txs[3]], NOW);
    expect(summarySpeech(empty)).toContain("koi nayi entry nahi");
  });
});

describe("due dates and ageing", () => {
  it("parses spoken due dates", () => {
    expect(parseDueDate("agle hafte tak", NOW)).toBe("2026-12-07");
    expect(parseDueDate("Sharma ji ka 500 udhaar 15 tareekh tak", NOW)).toBe("2026-12-15");
    expect(parseDueDate("pandrah tarikh tak", NOW)).toBe("2026-12-15");
    expect(parseDueDate("kal tak de dega", NOW)).toBe("2026-12-01");
    expect(parseDueDate("10 din mein", NOW)).toBe("2026-12-10");
    expect(parseDueDate("mahine ke ant tak", NOW)).toBe("2026-11-30");
    expect(parseDueDate("ravivaar tak", NOW)).toBe("2026-12-06"); // 30 Nov 2026 is a Monday
    expect(parseDueDate("Sharma ji ka 500 udhaar", NOW)).toBeNull();
  });
  it("strips the date phrase so the amount is not ambiguous", () => {
    expect(stripDueDate("Sharma ji ka 500 udhaar 15 tareekh tak", NOW)).not.toContain("15");
    expect(findDueDate("15 tarikh ko", NOW)?.date).toBe("2026-12-15");
    const t = "Sharma ji ka paanch sau udhaar likho pandrah tareekh tak";
    expect(decide(ruleUnderstand(t, customers), t, { customers, txs: [], mode: "shopkeeper", now: NOW })).toMatchObject({
      kind: "confirm", amountPaise: 50000, dueDate: "2026-12-15", prompt: "Sharma ji ke khate mein ₹500 15 Dec tak ke liye jod doon?",
    });
  });
  it("ignores an AI due date that is in the past or far away (model hallucination)", () => {
    const t = "Sharma ji ka 500 udhaar likho";
    const nlu = { ...ruleUnderstand(t, customers), engine: "gemini" as const, intent: "add_credit" as const, amount: 500, confidence: 0.95 };
    const ctx = { customers, txs: [], mode: "shopkeeper" as const, now: NOW };
    expect(decide({ ...nlu, date: "2023-10-15" }, t, ctx)).toMatchObject({ kind: "confirm", dueDate: undefined });
    expect(decide({ ...nlu, date: "2026-12-20" }, t, ctx)).toMatchObject({ kind: "confirm", dueDate: "2026-12-20" });
  });
  it("FIFO ageing buckets and overdue", () => {
    const txs = [
      tx("c1", "credit", 100000, at(2026, 10, 10)), // 51 days, no due date -> overdue after 30-day term
      tx("c1", "credit", 50000, at(2026, 11, 20)), // 10 days
      tx("c1", "payment", 40000, at(2026, 11, 25)), // settles oldest first
      tx("c2", "credit", 20000, at(2026, 11, 28), { dueDate: "2026-11-29" }), // due date passed
      tx("c3", "credit", 30000, at(2026, 11, 29), { dueDate: "2026-12-05" }), // not yet due
    ];
    expect(unpaidLots(txs, "c1", NOW).map((l) => l.paise)).toEqual([60000, 50000]);
    const a = ageing(customers, txs, NOW);
    expect(a.totals).toEqual({ d0_7: 50000, d8_30: 50000, d30p: 60000 });
    expect(a.rows.map((r) => [r.customer.id, r.overdue])).toEqual([["c1", true], ["c2", true], ["c3", false]]);
    expect(a.overdueCount).toBe(2);
    expect(isOverdue(txs, "c3", NOW)).toBe(false);
    expect(a.rows.find((r) => r.customer.id === "c3")?.nextDue).toBe("2026-12-05");
    // reminder list puts overdue first even when the balance is smaller
    const s = dashboardStats(customers, txs, NOW);
    expect(s.needReminder.map((r) => r.customer.id)).toEqual(["c1", "c2"]);
    expect(s.needReminder[1].overdue).toBe(true);
  });
  it("credit limit warning on confirm (does not block)", () => {
    const txs = [tx("c3", "credit", 90000, at(2026, 11, 28))];
    expect(creditLimitWarning(customers[2], txs, 5000)).toBeNull();
    expect(creditLimitWarning(customers[2], txs, 20000)).toContain("udhaar seema ₹1,000");
    const t = "Gupta aunty ka 200 udhaar likho";
    const d = decide(ruleUnderstand(t, customers), t, { customers, txs, mode: "shopkeeper", now: NOW });
    expect(d).toMatchObject({ kind: "confirm", amountPaise: 20000 });
    expect(d.kind === "confirm" && d.warning).toContain("₹1,100");
  });
});

describe("new voice intents", () => {
  it("rule intents", () => {
    expect(ruleIntent("aaj ka hisaab batao")).toBe("daily_summary");
    expect(ruleIntent("today's summary")).toBe("daily_summary");
    expect(ruleIntent("आज का हिसाब बताओ")).toBe("daily_summary");
    expect(ruleIntent("galti ho gayi")).toBe("undo");
    expect(ruleIntent("pichhli entry cancel karo")).toBe("undo");
    expect(ruleIntent("undo")).toBe("undo");
    expect(ruleIntent("sabko reminder bhejo")).toBe("bulk_reminder");
    expect(ruleIntent("sab ko yaad dila do")).toBe("bulk_reminder");
    expect(ruleIntent("Sharma ji ka statement share karo")).toBe("share_statement");
    expect(ruleIntent("naya grahak Verma ji banao")).toBe("add_customer");
    // old intents unchanged
    expect(ruleIntent("Sharma ji ko yaad dila do")).toBe("send_reminder");
    expect(ruleIntent("Ramesh ji ka kitna baaki hai?")).toBe("check_balance");
    // customer replies never trigger shopkeeper-only intents
    expect(ruleIntent("galti ho gayi maine aath sau de diye", "customer")).toBe("customer_payment_claim");
  });
  it("Gemini schema knows the new intents", () => {
    for (const i of ["daily_summary", "undo", "add_customer", "bulk_reminder", "share_statement"]) {
      expect(INTENTS).toContain(i);
      expect(coerceNlu({ intent: i }).intent).toBe(i);
      expect(buildNluSystemPrompt([], "shopkeeper")).toContain(i);
    }
  });
  const txs = [tx("c1", "credit", 240000, at(2026, 11, 30, 9)), tx("c2", "credit", 85000, at(2026, 11, 1))];
  const ctx = { customers, txs, mode: "shopkeeper" as const, now: NOW, offerNewCustomer: true };
  const run = (t: string) => decide(ruleUnderstand(t, customers), t, ctx);
  it("undo decision shows the last entry", () => {
    expect(run("galti ho gayi")).toMatchObject({ kind: "undo", tx: { id: txs[0].id }, speech: "Pichhli entry: Sharma ji — ₹2,400 udhaar. Ise cancel kar doon?" });
    expect(decide(emptyNlu(), "undo", { ...ctx, txs: [] }, { intent: "undo" })).toMatchObject({ kind: "info" });
  });
  it("daily summary decision", () => {
    expect(run("aaj ka hisaab batao")).toMatchObject({ kind: "summary", summary: { givenTodayPaise: 240000 } });
  });
  it("bulk reminder lists everyone with dues", () => {
    expect(run("sabko reminder bhejo")).toMatchObject({ kind: "bulk", customerIds: ["c1", "c2"] });
  });
  it("statement for a known customer", () => {
    expect(run("Sharma ji ka statement share karo")).toMatchObject({ kind: "statement", customerId: "c1" });
  });
  it("unknown name on credit offers a new customer, keeping the amount pending", () => {
    expect(run("Verma ji ka 300 udhaar likho")).toMatchObject({ kind: "new_customer", name: "Verma ji", pending: { intent: "add_credit", amountPaise: 30000 } });
    // without the flag the old behaviour stays (confirm with a new khata)
    const t = "Verma ji ka 300 udhaar likho";
    expect(decide(ruleUnderstand(t, customers), t, { customers, txs, mode: "shopkeeper" })).toMatchObject({ kind: "confirm", newCustomer: true });
  });
  it("add customer by voice", () => {
    expect(newCustomerName("naya grahak Verma ji banao")).toBe("Verma ji");
    expect(newCustomerName("naya grahak Kavita didi jodo")).toBe("Kavita didi");
    expect(run("naya grahak Verma ji banao")).toMatchObject({ kind: "new_customer", name: "Verma ji" });
    expect(run("naya grahak Sharma ji banao")).toMatchObject({ kind: "info" });
  });
  it("after the customer is created the pending credit continues to a confirm", () => {
    const withV = [...customers, cust("c9", "Verma ji")];
    const d = decide(emptyNlu(), "", { ...ctx, customers: withV }, { intent: "add_credit", customerId: "c9", customerName: "Verma ji", amountPaise: 30000 });
    expect(d).toMatchObject({ kind: "confirm", customerId: "c9", amountPaise: 30000, newCustomer: false });
  });
});

describe("spoken phone numbers", () => {
  it("digits and Hindi digit words", () => {
    expect(parsePhone("98765 43210")).toBe("9876543210");
    expect(parsePhone("+91 98765-43210")).toBe("9876543210");
    expect(parsePhone("nau aath saat chhe paanch char teen do ek shunya")).toBe("9876543210");
    expect(parsePhone("nau aath double saat chhe paanch char teen do ek")).toBe("9877654321");
    expect(parsePhone("९८७६५४३२१०")).toBe("9876543210");
    expect(parsePhone("haan")).toBeNull();
    expect(parsePhone("12345")).toBeNull();
  });
});

describe("UPI collect", () => {
  it("validates UPI IDs", () => {
    expect(isValidUpiId("sharmastore@okicici")).toBe(true);
    expect(isValidUpiId("98765@ybl")).toBe(true);
    expect(isValidUpiId("not an id")).toBe(false);
    expect(isValidUpiId("")).toBe(false);
  });
  it("builds a upi://pay link with the exact amount from paise", () => {
    expect(upiLink({ upiId: "sharmastore@okicici", payeeName: "Meri Kirana Dukaan", amountPaise: 160050 })).toBe(
      "upi://pay?pa=sharmastore@okicici&pn=Meri%20Kirana%20Dukaan&am=1600.50&cu=INR&tn=Udhaar",
    );
    expect(upiLink({ upiId: "a@ybl", payeeName: "X", amountPaise: 240000 })).toContain("am=2400.00");
    expect(() => upiLink({ upiId: "bad", payeeName: "X" })).toThrow();
    expect(upiFooter("hi", "upi://pay?pa=a@ybl")).toBe("UPI se turant bhejein: upi://pay?pa=a@ybl");
  });
});

describe("statements", () => {
  const txs = [
    tx("c1", "credit", 240000, at(2026, 11, 20), { note: "Atta, daal" }),
    tx("c1", "payment", 80000, at(2026, 11, 25), { source: "verified_claim" }),
    tx("c2", "credit", 1000, at(2026, 11, 26), { note: '=cmd "x"' }),
  ];
  it("WhatsApp text statement", () => {
    const s = statementText(customers[0], txs, "Meri Kirana Dukaan", { now: NOW, upiLine: "UPI se turant bhejein: upi://pay?pa=a@ybl" });
    expect(s).toContain("*Meri Kirana Dukaan — Khata statement*");
    expect(s).toContain("Udhaar  +₹2,400  (Atta, daal)");
    expect(s).toContain("Jama (verified)  -₹800");
    expect(s).toContain("*Baaki: ₹1,600*");
    expect(s).toContain("upi://pay");
    expect(s).not.toContain("Ramesh");
  });
  it("CSV export with running balance, escaping and BOM", () => {
    const csv = ledgerCsv(customers, txs);
    expect(csv.startsWith("\uFEFFdate,customer,phone,type,amount_inr,balance_after_inr")).toBe(true);
    const lines = csv.trim().split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[2]).toContain(",Sharma ji,919800000001,payment,800.00,1600.00,");
    expect(lines[3]).toContain(`"'=cmd ""x"""`);
  });
});

describe("flow phases for new features", () => {
  it("undo review is answerable by voice and cancellable", () => {
    const t = tx("c1", "credit", 1000, at(2026, 11, 30));
    let s = flowReducer(initialFlow, { type: "TRANSCRIBED", text: "galti ho gayi" });
    s = flowReducer(s, { type: "DECIDED", decision: { kind: "undo", tx: t, customerName: "Sharma ji", speech: "" } });
    expect(s.phase.name).toBe("undo_review");
    s = flowReducer(s, { type: "START_LISTENING" });
    expect(answeringPhase(s)?.name).toBe("undo_review");
    s = flowReducer(flowReducer(s, { type: "STOP_LISTENING" }), { type: "DENY" });
    expect(s.phase).toMatchObject({ name: "done", tone: "info" });
  });
  it("new customer card collects phone and language", () => {
    let s = flowReducer(initialFlow, { type: "DECIDED", decision: { kind: "new_customer", name: "Verma ji", speech: "", pending: {} }, defaultLang: "mr" });
    expect(s.phase).toMatchObject({ name: "new_customer", customerName: "Verma ji", lang: "mr" });
    s = flowReducer(s, { type: "NEW_CUSTOMER_UPDATE", phone: "9876543210", lang: "ta" });
    expect(s.phase).toMatchObject({ phone: "9876543210", lang: "ta" });
  });
  it("summary is a display phase and a new command can follow it", () => {
    let s = flowReducer(initialFlow, { type: "DECIDED", decision: { kind: "summary", summary: dailySummary(customers, [], NOW), speech: "" } });
    expect(s.phase.name).toBe("summary");
    expect(answeringPhase(s)).toBeNull();
    s = flowReducer(s, { type: "TRANSCRIBED", text: "Sharma ji ka kitna baaki hai" });
    expect(s.phase).toMatchObject({ name: "understanding", mode: "command" });
  });
});

describe("demo data", () => {
  it("has overdue and not-yet-due customers for the ageing view", () => {
    const now = new Date(2026, 10, 30, 12, 0);
    const d = buildDemo(defaultSettings, now);
    const a = ageing(d.customers, d.transactions, now);
    expect(a.overdueCount).toBeGreaterThanOrEqual(2);
    expect(a.rows[0].overdue).toBe(true);
    expect(localDate(now)).toBe("2026-11-30");
  });
});
