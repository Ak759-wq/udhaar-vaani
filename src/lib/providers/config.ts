/** Server-side provider selection. Reads env only on the server; never import from client components. */
export type SttEngine = "openai-whisper-1" | "groq-whisper-large-v3-turbo" | "browser-whisper" | "mock";
export type LlmEngine = "openai" | "groq" | "rules";
export type TtsEngine = "openai" | "browser";

type Env = Record<string, string | undefined>;

export interface ProviderConfig {
  stt: SttEngine;
  llm: LlmEngine;
  tts: TtsEngine;
  mock: boolean;
  openai: boolean;
  groq: boolean;
  llmModel: string | null;
}

const set = (v?: string) => !!v && v.trim().length > 0;

export function providerConfig(env: Env = process.env): ProviderConfig {
  const openai = set(env.OPENAI_API_KEY);
  const groq = set(env.GROQ_API_KEY);
  const mock = env.MOCK_PROVIDERS === "1";
  return {
    stt: openai ? "openai-whisper-1" : groq ? "groq-whisper-large-v3-turbo" : mock ? "mock" : "browser-whisper",
    llm: openai ? "openai" : groq ? "groq" : "rules",
    tts: openai ? "openai" : "browser",
    mock,
    openai,
    groq,
    llmModel: openai ? env.OPENAI_MODEL || "gpt-4o-mini" : groq ? env.GROQ_MODEL || "openai/gpt-oss-20b" : null,
  };
}

export function sttEndpoint(env: Env = process.env): { url: string; key: string; model: string } | null {
  if (set(env.OPENAI_API_KEY)) return { url: "https://api.openai.com/v1/audio/transcriptions", key: env.OPENAI_API_KEY!.trim(), model: "whisper-1" };
  if (set(env.GROQ_API_KEY)) return { url: "https://api.groq.com/openai/v1/audio/transcriptions", key: env.GROQ_API_KEY!.trim(), model: "whisper-large-v3-turbo" };
  return null;
}

export function chatEndpoint(env: Env = process.env): { url: string; key: string; model: string; provider: "openai" | "groq" } | null {
  if (set(env.OPENAI_API_KEY))
    return { url: "https://api.openai.com/v1/chat/completions", key: env.OPENAI_API_KEY!.trim(), model: env.OPENAI_MODEL || "gpt-4o-mini", provider: "openai" };
  if (set(env.GROQ_API_KEY))
    return { url: "https://api.groq.com/openai/v1/chat/completions", key: env.GROQ_API_KEY!.trim(), model: env.GROQ_MODEL || "openai/gpt-oss-20b", provider: "groq" };
  return null;
}
