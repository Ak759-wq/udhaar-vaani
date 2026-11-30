/** Server-side provider selection. Reads env only on the server; never import from client components. */
export type SttEngine = "gemini" | "openai-whisper-1" | "groq-whisper-large-v3-turbo" | "none" | "mock";
export type LlmEngine = "gemini" | "openai" | "groq" | "rules";
export type TtsEngine = "openai" | "browser";

type Env = Record<string, string | undefined>;

export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";
/** Tried in order when the configured model returns 404 / model-not-found. */
export const GEMINI_FALLBACK_MODELS = ["gemini-flash-latest", "gemini-2.5-flash-lite"];
export const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

export interface ProviderConfig {
  stt: SttEngine;
  llm: LlmEngine;
  tts: TtsEngine;
  mock: boolean;
  gemini: boolean;
  openai: boolean;
  groq: boolean;
  sttModel: string | null;
  llmModel: string | null;
}

const set = (v?: string) => !!v && v.trim().length > 0;

export function geminiKey(env: Env = process.env): string | null {
  if (set(env.GEMINI_API_KEY)) return env.GEMINI_API_KEY!.trim();
  if (set(env.GOOGLE_API_KEY)) return env.GOOGLE_API_KEY!.trim();
  return null;
}

export function geminiModel(env: Env = process.env): string {
  return set(env.GEMINI_MODEL) ? env.GEMINI_MODEL!.trim() : GEMINI_DEFAULT_MODEL;
}

/** Engine order: Gemini > OpenAI > Groq. Mock only with MOCK_PROVIDERS=1 and no real key. */
export function providerConfig(env: Env = process.env): ProviderConfig {
  const gemini = !!geminiKey(env);
  const openai = set(env.OPENAI_API_KEY);
  const groq = set(env.GROQ_API_KEY);
  const mock = env.MOCK_PROVIDERS === "1";
  const stt: SttEngine = gemini ? "gemini" : openai ? "openai-whisper-1" : groq ? "groq-whisper-large-v3-turbo" : mock ? "mock" : "none";
  const llm: LlmEngine = gemini ? "gemini" : openai ? "openai" : groq ? "groq" : "rules";
  return {
    stt,
    llm,
    tts: openai ? "openai" : "browser",
    mock,
    gemini,
    openai,
    groq,
    sttModel: stt === "gemini" ? geminiModel(env) : stt === "openai-whisper-1" ? "whisper-1" : stt === "groq-whisper-large-v3-turbo" ? "whisper-large-v3-turbo" : null,
    llmModel: gemini ? geminiModel(env) : openai ? env.OPENAI_MODEL || "gpt-4o-mini" : groq ? env.GROQ_MODEL || "openai/gpt-oss-20b" : null,
  };
}

/** OpenAI-compatible Whisper endpoint (used when no Gemini key). */
export function sttEndpoint(env: Env = process.env): { url: string; key: string; model: string } | null {
  if (set(env.OPENAI_API_KEY)) return { url: "https://api.openai.com/v1/audio/transcriptions", key: env.OPENAI_API_KEY!.trim(), model: "whisper-1" };
  if (set(env.GROQ_API_KEY)) return { url: "https://api.groq.com/openai/v1/audio/transcriptions", key: env.GROQ_API_KEY!.trim(), model: "whisper-large-v3-turbo" };
  return null;
}

export type ChatProvider = "gemini" | "openai" | "groq";

export function chatEndpoint(env: Env = process.env): { url: string; key: string; model: string; provider: ChatProvider } | null {
  const g = geminiKey(env);
  if (g) return { url: `${GEMINI_BASE}/openai/chat/completions`, key: g, model: geminiModel(env), provider: "gemini" };
  if (set(env.OPENAI_API_KEY))
    return { url: "https://api.openai.com/v1/chat/completions", key: env.OPENAI_API_KEY!.trim(), model: env.OPENAI_MODEL || "gpt-4o-mini", provider: "openai" };
  if (set(env.GROQ_API_KEY))
    return { url: "https://api.groq.com/openai/v1/chat/completions", key: env.GROQ_API_KEY!.trim(), model: env.GROQ_MODEL || "openai/gpt-oss-20b", provider: "groq" };
  return null;
}
