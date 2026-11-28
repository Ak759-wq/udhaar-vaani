import { NextResponse } from "next/server";
import { providerConfig } from "@/lib/providers/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const c = providerConfig();
  return NextResponse.json({
    ok: true,
    stt: {
      engine: c.stt,
      server: c.stt !== "browser-whisper",
      label:
        c.stt === "openai-whisper-1"
          ? "OpenAI Whisper (whisper-1) · server"
          : c.stt === "groq-whisper-large-v3-turbo"
            ? "Whisper large-v3-turbo via Groq · server"
            : c.stt === "mock"
              ? "TEST MODE · mocked transcription"
              : "Open-source Whisper in your browser · no key needed",
    },
    nlu: { engine: c.llm, model: c.llmModel, label: c.llm === "rules" ? "Built-in Hinglish rule engine" : `${c.llmModel} + rule validator` },
    tts: { engine: c.tts, label: c.tts === "openai" ? "OpenAI TTS" : "Browser voice (speechSynthesis)" },
    messaging: { engine: "whatsapp_link", label: "WhatsApp click-to-chat · automated delivery simulated" },
    keys: { openai: c.openai, groq: c.groq },
    mock: c.mock,
  });
}
