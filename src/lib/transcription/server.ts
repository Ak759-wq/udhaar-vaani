/**
 * Server-side Whisper (OpenAI whisper-1 or Groq whisper-large-v3-turbo; same OpenAI-compatible API).
 * Called only from /api/transcribe. API keys never reach the browser.
 */
import { sttEndpoint } from "../providers/config";
import { languageNameToCode, whisperPrompt } from "./shared";

export interface ServerTranscript {
  text: string;
  language: string | null;
  duration: number | null;
  engine: string;
}

export class TranscriptionError extends Error {
  constructor(public code: "not_configured" | "upstream" | "bad_audio", message: string, public status = 500) {
    super(message);
  }
}

export async function transcribeOnServer(
  audio: Blob,
  filename: string,
  opts: { language?: string; customers?: string[] },
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<ServerTranscript> {
  const ep = sttEndpoint(env);
  if (!ep) throw new TranscriptionError("not_configured", "No server speech key configured (OPENAI_API_KEY / GROQ_API_KEY).", 503);
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", ep.model);
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  const lang = opts.language && opts.language !== "auto" ? (opts.language === "bho" ? "hi" : opts.language) : undefined;
  if (lang) form.append("language", lang);
  form.append("prompt", whisperPrompt(opts.customers ?? []));

  let res: Response;
  try {
    res = await fetchImpl(ep.url, { method: "POST", headers: { Authorization: `Bearer ${ep.key}` }, body: form });
  } catch {
    throw new TranscriptionError("upstream", "Could not reach the speech service. Check the internet connection.", 502);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const status = res.status === 400 ? 422 : 502;
    throw new TranscriptionError(res.status === 400 ? "bad_audio" : "upstream", `Speech service error ${res.status}: ${body.slice(0, 200)}`, status);
  }
  const json = (await res.json()) as { text?: string; language?: string; duration?: number };
  return {
    text: (json.text ?? "").trim(),
    language: languageNameToCode(json.language ?? null),
    duration: typeof json.duration === "number" ? json.duration : null,
    engine: ep.model,
  };
}
