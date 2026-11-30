import { NextResponse } from "next/server";
import { providerConfig } from "@/lib/providers/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const c = providerConfig();
  return NextResponse.json({
    ok: true,
    stt: {
      engine: c.stt,
      model: c.sttModel,
      server: c.stt !== "none",
      configured: c.stt !== "none",
      label:
        c.stt === "gemini"
          ? `Google Gemini speech-to-text (${c.sttModel}) · server`
          : c.stt === "openai-whisper-1"
            ? "OpenAI Whisper (whisper-1) · server"
            : c.stt === "groq-whisper-large-v3-turbo"
              ? "Whisper large-v3-turbo via Groq · server"
              : c.stt === "mock"
                ? "TEST MODE · mocked transcription"
                : "Voice key not set — add GEMINI_API_KEY",
    },
    nlu: { engine: c.llm, model: c.llmModel, label: c.llm === "rules" ? "Built-in Hinglish rule engine" : `${c.llm === "gemini" ? "Google Gemini " : ""}${c.llmModel} + rule validator` },
    tts: { engine: c.tts, label: c.tts === "openai" ? "OpenAI TTS" : "Browser voice (speechSynthesis)" },
    messaging: { engine: "whatsapp_link", label: "WhatsApp click-to-chat · automated delivery simulated" },
    keys: { gemini: c.gemini, openai: c.openai, groq: c.groq },
    mock: c.mock,
  });
}
