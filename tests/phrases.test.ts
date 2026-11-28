import { describe, it, expect } from "vitest";
import { ruleUnderstand } from "@/lib/nlu/rules";
import { decide } from "@/lib/nlu/validate";
import { buildDemo, defaultSettings } from "@/lib/store";

const demo = buildDemo(defaultSettings, new Date("2026-11-29T10:00:00+05:30"));
const ctx = { customers: demo.customers, txs: demo.transactions, mode: "shopkeeper" as const };
const run = (t: string) => decide(ruleUnderstand(t, demo.customers), t, ctx);

describe("demo phrases against seeded khata", () => {
  it.each([
    ["Patil kaka ne dedh sau jama kiye", { kind: "confirm", intent: "record_payment", customerId: "cust_patil", amountPaise: 15000 }],
    ["Murugan anna ka kitna baaki hai", { kind: "balance", customerId: "cust_murugan", balancePaise: 100000 }],
    ["Gupta aunty ko yaad dila do", { kind: "reminder", customerId: "cust_gupta" }],
    ["शर्मा जी का दो हज़ार चार सौ उधार है", { kind: "confirm", intent: "add_credit", customerId: "cust_sharma", amountPaise: 240000 }],
    ["शर्माजी का २४०० उधार लिखो", { kind: "confirm", customerId: "cust_sharma", amountPaise: 240000 }],
    ["Ramesh ji ka saade teen sau udhaar likh do", { kind: "confirm", customerId: "cust_ramesh", amountPaise: 35000 }],
    ["Ramesh ji ne paanch sau rupaye de diye", { kind: "confirm", intent: "record_payment", customerId: "cust_ramesh", amountPaise: 50000 }],
  ])("%s", (t, expected) => {
    expect(run(t)).toMatchObject(expected);
  });
});
