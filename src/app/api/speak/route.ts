import { providerConfig } from "@/lib/providers/config";

export const dynamic = "force-dynamic";

/** Server TTS only when OPENAI_API_KEY is set; otherwise the browser's speechSynthesis is used. */
export async function POST(req: Request) {
  const cfg = providerConfig();
  if (cfg.tts !== "openai") return Response.json({ error: "not_configured", fallback: "browser" }, { status: 501 });
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  if (!text) return Response.json({ error: "bad_request" }, { status: 400 });
  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY!.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts",
      voice: process.env.OPENAI_TTS_VOICE || "nova",
      input: text.slice(0, 1500),
      response_format: "mp3",
      instructions: "Warm, friendly Indian shop assistant. Speak Hinglish naturally, at a calm pace.",
    }),
  }).catch(() => null);
  if (!res || !res.ok) return Response.json({ error: "upstream", fallback: "browser" }, { status: 502 });
  return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
