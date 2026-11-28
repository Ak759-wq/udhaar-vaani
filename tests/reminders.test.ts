import { describe, it, expect } from "vitest";
import { buildReminder, interpretEdit } from "@/lib/reminders";
import { whatsappLink, makeDelivery, normalisePhone } from "@/lib/messaging";

describe("reminders + messaging", () => {
  it("builds the canonical Hindi reminder", () => {
    expect(buildReminder("hi", { name: "Sharma ji", amountPaise: 240000, shop: "Gupta Kirana" })).toBe(
      "Namaste Sharma ji! Aasha hai aap acche honge. Aapke khate mein ₹2,400 baaki hain. Jab aapko suvidha ho, kripya payment kar dijiye. Dhanyavaad! — Gupta Kirana",
    );
  });
  it("supports all five languages and tones", () => {
    for (const l of ["hi", "bho", "mr", "ta", "en"] as const)
      for (const t of ["warm", "short", "extra_polite"] as const) expect(buildReminder(l, { name: "X", amountPaise: 100, shop: "S" }, t)).toContain("₹1");
  });
  it("interprets voice edits", () => {
    expect(interpretEdit("Marathi mein bhejo", { lang: "hi", tone: "warm" })).toMatchObject({ lang: "mr", understood: true });
    expect(interpretEdit("thoda chhota karo", { lang: "hi", tone: "warm" })).toMatchObject({ tone: "short" });
    expect(interpretEdit("aur politely likho, 5 tarikh tak", { lang: "hi", tone: "warm" })).toMatchObject({ tone: "extra_polite", dueDate: "5 tarikh" });
    expect(interpretEdit("blah", { lang: "hi", tone: "warm" }).understood).toBe(false);
  });
  it("wa.me links", () => {
    expect(normalisePhone("98765 43210")).toBe("919876543210");
    expect(whatsappLink("Hi ₹2", "9876543210")).toBe("https://wa.me/919876543210?text=Hi%20%E2%82%B92");
    expect(whatsappLink("x")).toBe("https://wa.me/?text=x");
    expect(makeDelivery("c1", "t", "hi", "simulated").label).toMatch(/Simulated/);
  });
});
