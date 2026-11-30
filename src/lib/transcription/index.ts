"use client";
/**
 * Transcription (client entry point). The browser records with MediaRecorder, converts the clip to
 * 16 kHz mono 16-bit WAV, and POSTs it to /api/transcribe. The server picks the engine:
 *   Google Gemini (GEMINI_API_KEY)  >  OpenAI whisper-1 (OPENAI_API_KEY)  >  Groq whisper-large-v3-turbo (GROQ_API_KEY)
 * No model is downloaded to the browser, and the Web Speech API is never used.
 */
import type { Recording } from "./recorder";
import { decodeTo16kMono, encodeWav, rms } from "./audio";

export interface TranscriptResult {
  text: string;
  language: string | null;
  engine: string;
}

export type SttErrorCode = "too_short" | "silent" | "network" | "unsupported_format" | "empty" | "engine" | "not_configured" | "quota" | "bad_audio";

export class SttError extends Error {
  constructor(public code: SttErrorCode, message: string) {
    super(message);
  }
}

export interface SttOptions {
  language: string;
  customers: string[];
  /** TEST MODE ONLY: honoured by the server solely when MOCK_PROVIDERS=1 */
  mockTranscript?: string;
}

export const NO_KEY_MESSAGE = "Voice key not set — add GEMINI_API_KEY (free at aistudio.google.com/apikey). You can type meanwhile.";

/** Convert the recording to WAV; if decoding fails (odd codec), fall back to the original blob. */
async function toUpload(rec: Recording): Promise<{ blob: Blob; filename: string }> {
  let pcm: Float32Array;
  try {
    pcm = await decodeTo16kMono(rec.blob);
  } catch {
    const ext = rec.mimeType.includes("mp4") ? "m4a" : rec.mimeType.includes("ogg") ? "ogg" : "webm";
    return { blob: rec.blob, filename: `speech.${ext}` };
  }
  if (pcm.length < 16000 * 0.4) throw new SttError("too_short", "Recording bahut chhoti thi. Mic dabakar poora vaakya boliye.");
  if (rms(pcm) < 0.003) throw new SttError("silent", "Awaaz bahut dheemi thi ya mic mute hai. Thoda paas aakar boliye.");
  return { blob: new Blob([encodeWav(pcm, 16000)], { type: "audio/wav" }), filename: "speech.wav" };
}

const PASS_THROUGH: SttErrorCode[] = ["too_short", "unsupported_format", "empty", "not_configured", "quota", "bad_audio", "network"];

export async function transcribe(rec: Recording, opts: SttOptions): Promise<TranscriptResult> {
  if (rec.durationMs < 500) throw new SttError("too_short", "Recording bahut chhoti thi. Mic dabakar poora vaakya boliye.");
  if (rec.blob.size < 1200) throw new SttError("too_short", "Kuch record nahi hua. Kripya dobara boliye.");

  const up = await toUpload(rec);
  const form = new FormData();
  form.append("audio", up.blob, up.filename);
  form.append("language", opts.language);
  form.append("customers", opts.customers.join("|"));
  if (opts.mockTranscript) form.append("mockTranscript", opts.mockTranscript);
  let res: Response;
  try {
    res = await fetch("/api/transcribe", { method: "POST", body: form });
  } catch {
    throw new SttError("network", "Network error — internet check karein, ya type karein.");
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = (j.error as SttErrorCode) ?? "engine";
    if (code === "not_configured") throw new SttError("not_configured", NO_KEY_MESSAGE);
    throw new SttError(PASS_THROUGH.includes(code) ? code : "engine", j.message ?? "Transcription failed. Dobara boliye ya type karein.");
  }
  const text = String(j.text ?? "").replace(/\[.*?\]|\(.*?\)/g, "").trim();
  if (!text) throw new SttError("empty", "Kuch sunai nahi diya. Kripya dobara boliye.");
  return { text, language: j.language ?? null, engine: j.engine ?? "server" };
}
