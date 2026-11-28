import { NextResponse } from "next/server";
import { providerConfig } from "@/lib/providers/config";
import { llmPolishReminder } from "@/lib/nlu/llm";

export const dynamic = "force-dynamic";

/** Optional LLM polish of a template reminder. 501 when no key: the client keeps the template. */
export async function POST(req: Request) {
  const cfg = providerConfig();
  if (cfg.llm === "rules") return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const { draft, language, instruction, amountText } = (await req.json().catch(() => ({}))) as Record<string, string>;
  if (!draft) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  try {
    const out = await llmPolishReminder(draft, language ?? "hi", instruction ?? "");
    // safety: the polished message must keep the exact amount
    if (!out || (amountText && !out.includes(amountText.replace("₹", "")))) return NextResponse.json({ text: draft, polished: false });
    return NextResponse.json({ text: out, polished: true });
  } catch {
    return NextResponse.json({ text: draft, polished: false });
  }
}
