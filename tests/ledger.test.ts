import { describe, it, expect } from "vitest";
import {
  balanceOf, makeTx, proposeClaim, verifyClaim, rejectClaim, formatINR, rupeesToPaise, dashboardStats,
  LedgerError, type Customer, type Transaction,
} from "@/lib/ledger";

const c = (id: string, name: string): Customer => ({ id, name, language: "hi", createdAt: "2026-10-01T00:00:00.000Z" });

describe("ledger", () => {
  it("computes balances in integer paise", () => {
    const txs = [
      makeTx({ customerId: "a", type: "credit", amountPaise: 240000, source: "voice" }),
      makeTx({ customerId: "a", type: "payment", amountPaise: 80000, source: "voice" }),
      makeTx({ customerId: "b", type: "credit", amountPaise: 15050, source: "voice" }),
    ];
    expect(balanceOf(txs, "a")).toBe(160000);
    expect(balanceOf(txs, "b")).toBe(15050);
    expect(balanceOf(txs, "z")).toBe(0);
  });

  it("avoids float drift (0.1 + 0.2 style)", () => {
    const txs: Transaction[] = [];
    for (let i = 0; i < 1000; i++) txs.push(makeTx({ customerId: "a", type: "credit", amountPaise: rupeesToPaise(0.1), source: "seed" }));
    expect(balanceOf(txs, "a")).toBe(10000);
  });

  it("rejects invalid amounts", () => {
    expect(() => makeTx({ customerId: "a", type: "credit", amountPaise: 10.5, source: "voice" })).toThrow(LedgerError);
    expect(() => makeTx({ customerId: "a", type: "credit", amountPaise: 0, source: "voice" })).toThrow(LedgerError);
    expect(() => makeTx({ customerId: "a", type: "credit", amountPaise: -5, source: "voice" })).toThrow(LedgerError);
  });

  it("formats INR with Indian grouping", () => {
    expect(formatINR(240000)).toBe("₹2,400");
    expect(formatINR(15000000)).toBe("₹1,50,000");
    expect(formatINR(15050)).toBe("₹150.50");
    expect(formatINR(-80000)).toBe("-₹800");
  });

  it("payment claims stay pending until verified and never touch the ledger themselves", () => {
    const txs = [makeTx({ customerId: "a", type: "credit", amountPaise: 240000, source: "voice" })];
    const claim = proposeClaim(txs, "a", 80000, "Maine aath sau rupaye de diye");
    expect(claim).toMatchObject({ status: "pending", previousBalancePaise: 240000, proposedBalancePaise: 160000 });
    expect(balanceOf(txs, "a")).toBe(240000);
    const { claim: v, tx } = verifyClaim(claim);
    expect(v.status).toBe("verified");
    expect(tx).toMatchObject({ type: "payment", amountPaise: 80000, source: "verified_claim" });
    expect(balanceOf([...txs, tx], "a")).toBe(160000);
    expect(() => verifyClaim(v)).toThrow(LedgerError);
    expect(rejectClaim(claim).status).toBe("rejected");
  });

  it("dashboard stats", () => {
    const now = new Date("2026-11-29T10:00:00+05:30");
    const customers = [c("a", "Sharma ji"), c("b", "Ramesh ji"), c("d", "Gupta aunty")];
    const txs = [
      makeTx({ customerId: "a", type: "credit", amountPaise: 240000, source: "seed", at: "2026-11-01T10:00:00.000Z" }),
      makeTx({ customerId: "b", type: "credit", amountPaise: 50000, source: "seed", at: "2026-11-27T10:00:00.000Z" }),
      makeTx({ customerId: "d", type: "credit", amountPaise: 30000, source: "seed", at: "2026-10-01T10:00:00.000Z" }),
      makeTx({ customerId: "d", type: "payment", amountPaise: 30000, source: "seed", at: "2026-11-10T10:00:00.000Z" }),
    ];
    const s = dashboardStats(customers, txs, now);
    expect(s.totalOutstandingPaise).toBe(290000);
    expect(s.customersPending).toBe(2);
    expect(s.collectedThisMonthPaise).toBe(30000);
    expect(s.needReminder.map((r) => r.customer.id)).toEqual(["a"]);
  });
});
