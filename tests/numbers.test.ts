import { describe, it, expect } from "vitest";
import { parseAmount, extractAmounts, normaliseDigits } from "@/lib/nlu/numbers";

const amt = (s: string) => parseAmount(s).amountPaise;

describe("Hinglish number parser", () => {
  it.each([
    ["Sharma ji ka do hazaar chaar sau udhaar hai", 2400],
    ["dedh sau", 150],
    ["dhai hazaar likh do", 2500],
    ["saade teen sau rupaye", 350],
    ["sava do sau", 225],
    ["sava sau rupaye", 125],
    ["paune teen sau", 275],
    ["paune do hazaar", 1750],
    ["dedh lakh", 150000],
    ["ek lakh pachaas hazaar", 150000],
    ["barah sau", 1200],
    ["do sau pachaas", 250],
    ["Maine aath sau rupaye de diye", 800],
    ["2400", 2400],
    ["₹2,400 likho", 2400],
    ["Rs. 1,250 jama", 1250],
    ["2.5k", 2500],
    ["2 hazaar 400", 2400],
    ["do hazaar aur chaar sau", 2400],
    ["pachchis rupaye", 25],
    ["nau sau ninyanve", 999],
    ["five hundred rupees", 500],
    ["two thousand four hundred", 2400],
    ["Saade saat sau", 750],
  ])("%s -> ₹%d", (text, rupees) => {
    expect(amt(text)).toBe(rupees * 100);
  });

  it("handles Devanagari digits and words", () => {
    expect(normaliseDigits("२४००")).toBe("2400");
    expect(amt("शर्मा जी का २४०० उधार")).toBe(240000);
    expect(amt("शर्मा जी का दो हज़ार चार सौ उधार है")).toBe(240000);
    expect(amt("डेढ़ सौ")).toBe(15000);
    expect(amt("साढ़े तीन सौ रुपये")).toBe(35000);
  });

  it("handles Marathi basics", () => {
    expect(amt("दोन हजार")).toBe(200000);
    expect(amt("pach shambhar")).toBe(50000);
    expect(amt("don hajar")).toBe(200000);
  });

  it("handles Tamil basics", () => {
    expect(amt("rendu aayiram")).toBe(200000);
    expect(amt("௮௦௦ rupees")).toBe(80000);
    expect(amt("anju nooru")).toBe(50000);
  });

  it("flags '800 ya 1800' as ambiguous", () => {
    const r = parseAmount("Sharma ji ka 800 ya 1800 likho");
    expect(r.ambiguous).toBe(true);
    expect(r.amountPaise).toBeNull();
    expect(r.alternatives.sort((a, b) => a - b)).toEqual([80000, 180000]);
    const w = parseAmount("aath sau ya atharah sau");
    expect(w.ambiguous).toBe(true);
    expect(w.alternatives.sort((a, b) => a - b)).toEqual([80000, 180000]);
  });

  it("does not treat verbs like 'dila do' as money", () => {
    expect(amt("Sharma ji ko yaad dila do")).toBeNull();
    expect(amt("Ramesh ji ka kitna baaki hai?")).toBeNull();
  });

  it("single number words: clear ones count, confusable ones ('do', 'ek') are weak", () => {
    expect(extractAmounts("pachaas udhaar")[0]).toMatchObject({ paise: 5000, strong: true });
    expect(extractAmounts("likh do")[0]).toMatchObject({ paise: 200, strong: false });
    expect(amt("do rupaye")).toBe(200);
  });

  it("ignores quantities and dates", () => {
    expect(amt("do kilo chawal, 120 rupaye")).toBe(12000);
    expect(amt("29 tarikh ko 500 diye")).toBe(50000);
  });

  it("returns null when nothing is said", () => {
    expect(amt("haan")).toBeNull();
  });
});
