import { NextResponse } from "next/server";
import { providerConfig } from "@/lib/providers/config";
import { ruleUnderstand } from "@/lib/nlu/rules";
import { llmUnderstand } from "@/lib/nlu/llm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { text?: string; customers?: string[]; mode?: "shopkeeper" | "customer"; context?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const text = (body.text ?? "").toString().slice(0, 1000).trim();
  if (!text) return NextResponse.json({ error: "empty", message: "No text to understand." }, { status: 400 });
  const customers = Array.isArray(body.customers) ? body.customers.slice(0, 500).map(String) : [];
  const mode = body.mode === "customer" ? "customer" : "shopkeeper";
  const rules = ruleUnderstand(text, customers.map((name) => ({ name })), mode);
  const cfg = providerConfig();
  if (cfg.llm === "rules") return NextResponse.json({ nlu: rules, rules, engine: "rules" });
  try {
    const ai = await llmUnderstand(text, customers, mode, body.context);
    if (ai) return NextResponse.json({ nlu: ai, rules, engine: ai.engine });
  } catch {
    // fall through to rules; the UI labels the engine used
  }
  return NextResponse.json({ nlu: rules, rules, engine: "rules", fallback: true });
}
