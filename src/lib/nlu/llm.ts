/** Optional LLM layer (Google Gemini > OpenAI > Groq gpt-oss-20b). Output is always re-validated by validate.ts. */
import { chatEndpoint, GEMINI_FALLBACK_MODELS, type ChatProvider } from "../providers/config";
import { NLU_JSON_SCHEMA, buildNluSystemPrompt, coerceNlu, type NluResult } from "./schema";

type Env = Record<string, string | undefined>;

async function chat(
  messages: { role: "system" | "user"; content: string }[],
  json: "schema" | "object" | "text",
  env: Env,
  fetchImpl: typeof fetch,
): Promise<{ content: string; provider: ChatProvider } | null> {
  const ep = chatEndpoint(env);
  if (!ep) return null;
  // Gemini: retry with fallback models when the configured one is not available (404)
  const models = ep.provider === "gemini" ? [ep.model, ...GEMINI_FALLBACK_MODELS].filter((m, i, a) => a.indexOf(m) === i) : [ep.model];
  let lastStatus = 0;
  for (const model of models) {
    const body: Record<string, unknown> = { model, messages, temperature: 0 };
    if (json === "schema") body.response_format = ep.provider === "openai" ? { type: "json_schema", json_schema: NLU_JSON_SCHEMA } : { type: "json_object" };
    if (json === "object") body.response_format = { type: "json_object" };
    const res = await fetchImpl(ep.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${ep.key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return { content: j.choices?.[0]?.message?.content ?? "", provider: ep.provider };
    }
    lastStatus = res.status;
    if (res.status !== 404) break;
  }
  throw new Error(`LLM error ${lastStatus}`);
}

export async function llmUnderstand(
  text: string,
  customers: string[],
  mode: "shopkeeper" | "customer",
  context: string | undefined,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<NluResult | null> {
  const sys =
    buildNluSystemPrompt(customers, mode, context) +
    "\nRespond ONLY with a JSON object with keys: intent, customer, amount, date, language, confidence, ambiguities, clarifying_question.";
  const r = await chat([{ role: "system", content: sys }, { role: "user", content: text }], "schema", env, fetchImpl);
  if (!r) return null;
  const m = r.content.match(/\{[\s\S]*\}/);
  const parsed = m ? JSON.parse(m[0]) : {};
  return { ...coerceNlu(parsed), engine: r.provider };
}

export async function llmPolishReminder(
  draft: string,
  language: string,
  instruction: string,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const r = await chat(
    [
      {
        role: "system",
        content:
          "You rewrite payment reminders for an Indian kirana shopkeeper. Keep it warm, respectful and culturally appropriate (use ji/aap). Keep the exact rupee amount and shop name unchanged. Never threaten or shame. Reply with ONLY the message text.",
      },
      { role: "user", content: `Language: ${language}\nInstruction: ${instruction || "polish it"}\nDraft:\n${draft}` },
    ],
    "text",
    env,
    fetchImpl,
  );
  const out = r?.content.trim();
  return out ? out.replace(/^"|"$/g, "") : null;
}
