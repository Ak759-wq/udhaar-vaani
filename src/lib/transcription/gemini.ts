/**
 * Google Gemini speech-to-text (server only, called from /api/transcribe).
 * Sends 16 kHz mono WAV as inline_data to generateContent and asks for a strict JSON {text, language}.
 * The API key travels in the x-goog-api-key header and never reaches the browser.
 */
import { GEMINI_BASE, GEMINI_FALLBACK_MODELS, geminiKey, geminiModel } from "../providers/config";
import { TranscriptionError } from "./errors";
import { languageNameToCode, LANG_LABEL } from "./shared";

type Env = Record<string, string | undefined>;

export interface GeminiTranscript {
  text: string;
  language: string | null;
  duration: number | null;
  engine: string;
}

export function geminiPrompt(customers: string[], language?: string): string {
  const names = customers.slice(0, 40).filter(Boolean);
  const lang = language && language !== "auto" ? LANG_LABEL[language] ?? language : null;
  return [
    "Transcribe this audio verbatim. The speaker is an Indian kirana (grocery) shopkeeper or a customer talking about udhaar (credit), payments, balances and reminders.",
    "They may speak Hindi, Hinglish, Bhojpuri, Marathi, Tamil or English, often mixed.",
    'Write Hindi, Hinglish and Bhojpuri in Roman script (Hinglish), the way people type on WhatsApp, e.g. "Sharma ji ka do hazaar chaar sau udhaar hai", "Ramesh ji ka kitna baaki hai?", "Gupta aunty ne paanch sau jama kiye", "haan bhej do".',
    'Keep number words exactly as spoken (e.g. "do hazaar chaar sau", "dedh sau", "dhai hazaar", "saade teen sau"); write digits only if the speaker said digits in English.',
    "Marathi and Tamil may be written in their own script or Roman script as heard. English stays English.",
    "Do NOT translate, summarise, correct grammar or add words. No timestamps, speaker labels or notes.",
    names.length ? `Known customer names (use these spellings when you hear them): ${names.join(", ")}.` : "",
    lang ? `The shop's language setting is ${lang}; expect it but transcribe whatever is actually spoken.` : "",
    'Set "language" to the main spoken language code: hi, bho, mr, ta or en.',
    'If there is no clear speech (silence, noise only), return {"text": "", "language": null}.',
  ]
    .filter(Boolean)
    .join("\n");
}

export function geminiRequestBody(audioBase64: string, mimeType: string, prompt: string) {
  return {
    contents: [{ role: "user", parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: audioBase64 } }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: { text: { type: "STRING" }, language: { type: "STRING", nullable: true } },
        required: ["text"],
      },
    },
  };
}

/** Pull {text, language} out of a generateContent response; tolerant of code fences or plain text. */
export function parseGeminiResponse(json: unknown): { text: string; language: string | null } {
  const j = json as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const raw = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
  if (!raw) return { text: "", language: null };
  const m = raw.replace(/^```(?:json)?\s*|\s*```$/g, "").match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const o = JSON.parse(m[0]) as { text?: unknown; language?: unknown };
      return {
        text: typeof o.text === "string" ? o.text.trim() : "",
        language: typeof o.language === "string" ? languageNameToCode(o.language) : null,
      };
    } catch {
      /* fall through to plain text */
    }
  }
  return { text: raw, language: null };
}

const isModelMissing = (status: number, body: string) => status === 404 || (status === 400 && /model.*(not found|not supported|does not exist)/i.test(body));

export async function transcribeWithGemini(
  audio: Blob,
  opts: { language?: string; customers?: string[] },
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<GeminiTranscript> {
  const key = geminiKey(env);
  if (!key) throw new TranscriptionError("not_configured", "GEMINI_API_KEY is not set.", 503);
  const mime = (audio.type || "audio/wav").split(";")[0] || "audio/wav";
  const data = Buffer.from(await audio.arrayBuffer()).toString("base64");
  const body = JSON.stringify(geminiRequestBody(data, mime, geminiPrompt(opts.customers ?? [], opts.language)));
  const models = [geminiModel(env), ...GEMINI_FALLBACK_MODELS].filter((m, i, a) => a.indexOf(m) === i);

  let lastErr = "";
  for (const model of models) {
    let res: Response;
    try {
      res = await fetchImpl(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body,
      });
    } catch {
      throw new TranscriptionError("network", "Google speech service tak nahi pahunch paaye. Internet check karein, ya type karein.", 502);
    }
    if (res.ok) {
      const parsed = parseGeminiResponse(await res.json().catch(() => ({})));
      return { text: parsed.text, language: parsed.language ?? (opts.language && opts.language !== "auto" ? opts.language : null), duration: null, engine: `gemini:${model}` };
    }
    const errBody = await res.text().catch(() => "");
    if (isModelMissing(res.status, errBody)) {
      lastErr = `model ${model} not available`;
      continue; // try the next fallback model
    }
    if (res.status === 429)
      throw new TranscriptionError("quota", "Google voice ki free limit abhi poori ho gayi hai. Thodi der baad boliye — tab tak type kar sakte hain.", 429);
    if (res.status === 401 || res.status === 403)
      throw new TranscriptionError("upstream", "Google API key sahi nahi lagi (GEMINI_API_KEY check karein). Tab tak type karein.", 502);
    if (res.status === 400)
      throw new TranscriptionError("bad_audio", "Audio samajh nahi aaya. Mic ke paas saaf boliye, ya type karein.", 422);
    throw new TranscriptionError("upstream", `Google speech service error ${res.status}: ${errBody.slice(0, 160)}`, 502);
  }
  throw new TranscriptionError("upstream", `No Gemini model available (${lastErr}). Set GEMINI_MODEL to a model your key can use.`, 502);
}
