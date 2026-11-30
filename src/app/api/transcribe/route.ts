import { NextResponse } from "next/server";
import { providerConfig } from "@/lib/providers/config";
import { transcribeOnServer } from "@/lib/transcription/server";
import { transcribeWithGemini } from "@/lib/transcription/gemini";
import { TranscriptionError } from "@/lib/transcription/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 25 * 1024 * 1024;
const MIN_BYTES = 1200;
const OK_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/m4a", "audio/x-m4a", "video/webm", "video/mp4", "application/octet-stream", ""];

export async function POST(req: Request) {
  const cfg = providerConfig();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "bad_request", message: "Expected multipart/form-data with an 'audio' file." }, { status: 400 });
  }
  const file = form.get("audio");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "bad_request", message: "Missing 'audio' file." }, { status: 400 });
  const type = (file.type || "").split(";")[0];
  if (!OK_TYPES.includes(type)) return NextResponse.json({ error: "unsupported_format", message: `Audio format ${type} is not supported.` }, { status: 415 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "too_large", message: "Recording is too long (max 25 MB)." }, { status: 413 });
  if (file.size < MIN_BYTES) return NextResponse.json({ error: "too_short", message: "Recording too short — please speak a little longer." }, { status: 422 });

  const language = String(form.get("language") ?? "auto");
  const customers = String(form.get("customers") ?? "").split("|").filter(Boolean);

  if (cfg.stt === "mock") {
    // TEST MODE ONLY (MOCK_PROVIDERS=1): echoes the scripted transcript so e2e tests are deterministic.
    const text = String(form.get("mockTranscript") ?? "Sharma ji ka do hazaar chaar sau udhaar hai");
    return NextResponse.json({ text, language: "hi", duration: null, engine: "mock", mock: true });
  }
  if (cfg.stt === "none") {
    return NextResponse.json(
      {
        error: "not_configured",
        engine: "none",
        message: "Voice key not set — add GEMINI_API_KEY (free at aistudio.google.com/apikey). You can type meanwhile.",
      },
      { status: 503 },
    );
  }
  try {
    let r;
    if (cfg.stt === "gemini") {
      r = await transcribeWithGemini(file, { language, customers });
    } else {
      const ext = type.includes("mp4") || type.includes("m4a") ? "m4a" : type.includes("wav") ? "wav" : type.includes("ogg") ? "ogg" : "webm";
      r = await transcribeOnServer(file, `speech.${ext}`, { language, customers });
    }
    if (!r.text) return NextResponse.json({ error: "empty", message: "Kuch sunai nahi diya. Kripya dobara boliye." }, { status: 422 });
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof TranscriptionError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
    return NextResponse.json({ error: "internal", message: "Transcription failed." }, { status: 500 });
  }
}
