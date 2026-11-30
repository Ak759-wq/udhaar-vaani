export const INTENTS = [
  "add_credit",
  "record_payment",
  "check_balance",
  "send_reminder",
  "customer_payment_claim",
  "daily_summary",
  "undo",
  "add_customer",
  "bulk_reminder",
  "share_statement",
  "confirm",
  "deny",
  "edit",
  "unknown",
] as const;
export type Intent = (typeof INTENTS)[number];

export interface NluResult {
  intent: Intent;
  customer: string | null;
  /** amount in rupees as spoken (may include .5 etc.) */
  amount: number | null;
  date: string | null;
  language: string | null;
  confidence: number; // 0..1
  ambiguities: string[];
  clarifying_question: string | null;
  /** where the result came from */
  engine?: "gemini" | "openai" | "groq" | "rules" | "mock";
}

/** OpenAI structured-output JSON schema (strict). */
export const NLU_JSON_SCHEMA = {
  name: "khata_command",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      intent: { type: "string", enum: [...INTENTS] },
      customer: { type: ["string", "null"], description: "Customer name with honorific as spoken, e.g. 'Sharma ji'" },
      amount: { type: ["number", "null"], description: "Amount in rupees. Convert Indian number words: do hazaar chaar sau=2400, dedh sau=150, dhai hazaar=2500, saade teen sau=350." },
      date: { type: ["string", "null"], description: "Due date as YYYY-MM-DD if one was mentioned (agle hafte tak, 15 tareekh tak), else null" },
      language: { type: ["string", "null"], description: "Language code of the utterance: hi, bho, mr, ta, en" },
      confidence: { type: "number" },
      ambiguities: { type: "array", items: { type: "string" } },
      clarifying_question: { type: ["string", "null"] },
    },
    required: ["intent", "customer", "amount", "date", "language", "confidence", "ambiguities", "clarifying_question"],
  },
} as const;

export function buildNluSystemPrompt(customers: string[], mode: "shopkeeper" | "customer", context?: string): string {
  return [
    "You are the language-understanding layer of Udhaar Vaani, a voice khata (credit ledger) assistant for Indian kirana shopkeepers.",
    "Input is a speech-to-text transcript in Hindi, Hinglish, Bhojpuri, Marathi, Tamil or English, possibly with accent errors.",
    mode === "customer"
      ? "The speaker is a CUSTOMER replying to a reminder. If they say they paid (e.g. 'Maine aath sau rupaye de diye'), intent=customer_payment_claim."
      : "The speaker is the SHOPKEEPER.",
    "Intents: add_credit (customer took goods on credit / udhaar likho / jod do), record_payment (customer paid the shopkeeper / jama / de gaye), check_balance (kitna baaki), send_reminder (yaad dila do / reminder bhejo — one customer), customer_payment_claim, daily_summary (aaj ka hisaab batao / today's summary / aaj kitna mila), undo (galti ho gayi / pichhli entry cancel karo / undo — cancel the last saved entry), add_customer (naya grahak banao / new customer, customer = the new name), bulk_reminder (sabko reminder bhejo — remind every customer with dues), share_statement (statement share karo / khata bhejo — send a customer their statement), confirm (haan/ji/theek hai/kar do), deny (nahi/mat karo/galat), edit (change the draft/amount), unknown.",
    "Convert Indian number expressions to rupees exactly. Never guess a missing or unclear amount: set amount=null, add an ambiguity and a short clarifying_question in Hinglish (e.g. 'Aapne ₹800 kaha ya ₹1,800?', 'Kripya amount ek baar dobara batayein.').",
    `Known customers: ${customers.length ? customers.join(", ") : "(none yet)"}. Map spoken names to the closest known customer spelling when clearly the same person; otherwise keep the spoken name.`,
    context ? `Conversation context: ${context}` : "",
    `Today's date is ${new Date().toISOString().slice(0, 10)}; resolve relative due dates from it.`,
    "confidence is your 0-1 certainty about intent+customer+amount together.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Validate an arbitrary object into NluResult (defensive against model drift). */
export function coerceNlu(raw: unknown): NluResult {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const intent = INTENTS.includes(o.intent as Intent) ? (o.intent as Intent) : "unknown";
  const amount = typeof o.amount === "number" && Number.isFinite(o.amount) && o.amount > 0 ? o.amount : null;
  const conf = typeof o.confidence === "number" ? Math.max(0, Math.min(1, o.confidence)) : 0;
  return {
    intent,
    customer: typeof o.customer === "string" && o.customer.trim() ? o.customer.trim() : null,
    amount,
    date: typeof o.date === "string" ? o.date : null,
    language: typeof o.language === "string" ? o.language : null,
    confidence: conf,
    ambiguities: Array.isArray(o.ambiguities) ? o.ambiguities.filter((x): x is string => typeof x === "string") : [],
    clarifying_question: typeof o.clarifying_question === "string" && o.clarifying_question ? o.clarifying_question : null,
  };
}
