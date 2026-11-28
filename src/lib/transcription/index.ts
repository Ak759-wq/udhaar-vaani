"use client";
/**
 * Transcription provider chain (client entry point):
 *   1. Server Whisper when configured: OpenAI whisper-1 > Groq whisper-large-v3-turbo   (POST /api/transcribe)
 *   2. Otherwise open-source Whisper running in the browser (transformers.js web worker)
 * Never uses the Web Speech API.
 */
import type { Recording } from "./recorder";
import { decodeTo16kMono, rms } from "./audio";
import { transcribeInBrowser, type WhisperSize } from "./browser";

export interface TranscriptResult {
  text: string;
  language: string | null;
  engine: string;
}

export class SttError extends Error {
  constructor(public code: "too_short" | "silent" | "network" | "unsupported_format" | "empty" | "engine" | "not_configured", message: string) {
    super(message);
  }
}

export interface SttOptions {
  serverEngine: boolean;
  model: WhisperSize;
  language: string;
  customers: string[];
  /** TEST MODE ONLY: honoured by the server solely when MOCK_PROVIDERS=1 */
  mockTranscript?: string;
}

export async function transcribe(rec: Recording, opts: SttOptions): Promise<TranscriptResult> {
  if (rec.durationMs < 500) throw new SttError("too_short", "Recording bahut chhoti thi. Mic dabakar poora vaakya boliye.");
  if (rec.blob.size < 1200) throw new SttError("too_short", "Kuch record nahi hua. Kripya dobara boliye.");

  if (opts.serverEngine) {
    const form = new FormData();
    const ext = rec.mimeType.includes("mp4") ? "m4a" : rec.mimeType.includes("ogg") ? "ogg" : "webm";
    form.append("audio", rec.blob, `speech.${ext}`);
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
      const code = (j.error as SttError["code"]) ?? "engine";
      throw new SttError(["too_short", "unsupported_format", "empty", "not_configured"].includes(code) ? code : "engine", j.message ?? "Transcription failed");
    }
    return { text: j.text, language: j.language ?? null, engine: j.engine ?? "server-whisper" };
  }

  let pcm: Float32Array;
  try {
    pcm = await decodeTo16kMono(rec.blob);
  } catch {
    throw new SttError("unsupported_format", "Is audio format ko decode nahi kar paaye. Kripya type karein.");
  }
  if (rms(pcm) < 0.003) throw new SttError("silent", "Awaaz bahut dheemi thi ya mic mute hai. Thoda paas aakar boliye.");
  try {
    const r = await transcribeInBrowser(pcm, opts.model, opts.language);
    const text = r.text.replace(/\[.*?\]|\(.*?\)/g, "").trim();
    if (!text) throw new SttError("empty", "Kuch sunai nahi diya. Kripya dobara boliye.");
    return { text, language: r.language ?? (opts.language !== "auto" ? opts.language : null), engine: `browser-whisper-${opts.model} (${r.device})` };
  } catch (e) {
    if (e instanceof SttError) throw e;
    throw new SttError("engine", `In-browser Whisper failed: ${(e as Error).message}. Internet (first download) check karein ya type karein.`);
  }
}
