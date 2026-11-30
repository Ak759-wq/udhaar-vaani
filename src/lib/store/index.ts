"use client";
/** localStorage-backed prototype store with a tiny subscribe API (useSyncExternalStore). */
import { useSyncExternalStore } from "react";
import { localDate, makeReversal, makeTx, uid, type Customer, type LangCode, type PaymentClaim, type Transaction } from "../ledger";
import type { DeliveryLog } from "../messaging";

export interface Settings {
  shopName: string;
  shopkeeperLang: LangCode;
  sttLanguage: "auto" | "hi" | "mr" | "ta" | "en";
  voiceOutput: boolean;
  /** shopkeeper's UPI ID for collect links / QR, e.g. sharmastore@okicici */
  upiId: string;
  /** interface labels: both (Hinglish · English), Hindi only, English only */
  uiLang: "both" | "hi" | "en";
}

export interface AppData {
  version: 1;
  settings: Settings;
  customers: Customer[];
  transactions: Transaction[];
  claims: PaymentClaim[];
  deliveries: DeliveryLog[];
  seeded: boolean;
}

const KEY = "udhaar-vaani:v1";

export const defaultSettings: Settings = { shopName: "Meri Kirana Dukaan", shopkeeperLang: "hi", sttLanguage: "hi", voiceOutput: true, upiId: "", uiLang: "both" };
const empty = (): AppData => ({ version: 1, settings: { ...defaultSettings }, customers: [], transactions: [], claims: [], deliveries: [], seeded: false });

let state: AppData = empty();
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      // tolerate settings saved by older versions (e.g. the removed in-browser `whisperModel` field)
      const { whisperModel: _legacy, ...settings } = (parsed.settings ?? {}) as Partial<Settings> & { whisperModel?: unknown };
      void _legacy;
      state = { ...empty(), ...parsed, settings: { ...defaultSettings, ...settings } };
    }
  } catch {
    state = empty();
  }
}

function commit(next: AppData) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full / private mode */
  }
  listeners.forEach((l) => l());
}

export function getState(): AppData {
  load();
  return state;
}

const serverSnapshot = empty();
export function useAppData(): AppData {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      const onStorage = (e: StorageEvent) => {
        if (e.key === KEY) { loaded = false; load(); cb(); }
      };
      window.addEventListener("storage", onStorage);
      return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
    },
    getState,
    () => serverSnapshot,
  );
}

export function useHydrated(): boolean {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}

// ---------- actions ----------
export const actions = {
  updateSettings(patch: Partial<Settings>) {
    const s = getState();
    commit({ ...s, settings: { ...s.settings, ...patch } });
  },
  addCustomer(input: { name: string; language?: LangCode; phone?: string; creditLimitPaise?: number }): Customer {
    const s = getState();
    const c: Customer = { id: uid("cust"), name: input.name.trim(), language: input.language ?? s.settings.shopkeeperLang, phone: input.phone, createdAt: new Date().toISOString(), ...(input.creditLimitPaise ? { creditLimitPaise: input.creditLimitPaise } : {}) };
    commit({ ...s, customers: [...s.customers, c] });
    return c;
  },
  updateCustomer(id: string, patch: Partial<Customer>) {
    const s = getState();
    commit({ ...s, customers: s.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  },
  addTransaction(tx: Omit<Transaction, "id" | "at">): Transaction {
    const s = getState();
    const t = makeTx(tx);
    commit({ ...s, transactions: [...s.transactions, t] });
    return t;
  },
  /** Undo: appends an opposite entry pointing at the original (never deletes). */
  reverseTransaction(txId: string): Transaction {
    const s = getState();
    const orig = s.transactions.find((t) => t.id === txId);
    if (!orig) throw new Error("Entry nahi mili");
    const r = makeReversal(orig, s.transactions);
    commit({ ...s, transactions: [...s.transactions, r] });
    return r;
  },
  addClaim(claim: PaymentClaim) {
    const s = getState();
    commit({ ...s, claims: [...s.claims, claim] });
  },
  resolveClaim(claim: PaymentClaim, tx?: Transaction) {
    const s = getState();
    commit({ ...s, claims: s.claims.map((c) => (c.id === claim.id ? claim : c)), transactions: tx ? [...s.transactions, tx] : s.transactions });
  },
  logDelivery(d: DeliveryLog) {
    const s = getState();
    commit({
      ...s,
      deliveries: [d, ...s.deliveries].slice(0, 200),
      customers: s.customers.map((c) => (c.id === d.customerId ? { ...c, lastReminderAt: d.at } : c)),
    });
  },
  seedDemo() {
    commit(buildDemo(getState().settings));
  },
  reset() {
    const settings = getState().settings;
    commit({ ...empty(), settings });
  },
};

export function buildDemo(settings: Settings, now = new Date()): AppData {
  const ago = (d: number, h = 10) => {
    const t = new Date(now.getTime() - d * 86_400_000);
    t.setHours(h, 15, 0, 0);
    return t.toISOString();
  };
  const C = (id: string, name: string, language: LangCode, phone: string, created: number): Customer => ({ id, name, language, phone, createdAt: ago(created) });
  const customers = [
    C("cust_sharma", "Sharma ji", "hi", "919800000001", 40),
    C("cust_ramesh", "Ramesh ji", "bho", "919800000002", 35),
    C("cust_gupta", "Gupta aunty", "hi", "919800000003", 30),
    C("cust_murugan", "Murugan anna", "ta", "919800000004", 25),
    C("cust_patil", "Patil kaka", "mr", "919800000005", 22),
  ];
  const due = (d: number) => localDate(new Date(now.getTime() + d * 86_400_000));
  const T = (customerId: string, type: "credit" | "payment", rupees: number, d: number, note?: string, dueIn?: number, h = 10): Transaction =>
    makeTx({ customerId, type, amountPaise: rupees * 100, source: "seed", at: ago(d, h), note, ...(dueIn !== undefined ? { dueDate: due(dueIn) } : {}) });
  const transactions = [
    T("cust_ramesh", "credit", 1850, 38, "Atta 10kg, daal, tel"),
    T("cust_ramesh", "payment", 1000, 9),
    T("cust_gupta", "credit", 640, 12, "Doodh, bread, sabun", 5),
    T("cust_gupta", "credit", 320, 3, "Chai patti, cheeni"),
    T("cust_murugan", "credit", 2200, 15, "Rice 25kg", -3),
    T("cust_murugan", "payment", 1200, 2),
    T("cust_patil", "credit", 450, 20, "Masala, besan"),
    T("cust_patil", "payment", 450, 6),
    T("cust_patil", "credit", 780, 1, "Tel 2L, poha", 6),
    T("cust_gupta", "payment", 200, 0, undefined, undefined, 8),
  ];
  return { version: 1, settings: { ...settings }, customers, transactions, claims: [], deliveries: [], seeded: true };
}
