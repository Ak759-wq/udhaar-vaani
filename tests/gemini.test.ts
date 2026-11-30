import { describe, it, expect, vi } from "vitest";
import { transcribeWithGemini, geminiPrompt, parseGeminiResponse } from "@/lib/transcription/gemini";
import { TranscriptionError } from "@/lib/transcription/errors";
import { providerConfig, chatEndpoint, sttEndpoint } from "@/lib/providers/config";
import { encodeWav } from "@/lib/transcription/audio";

const ok = (obj: unknown) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }), { status: 200 });
const wav = () => new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])], { type: "audio/wav" });

describe("transcribeWithGemini", () => {
  it("POSTs generateContent with x-goog-api-key and base64 audio/wav inline_data", async () => {
    const fetchMock = vi.fn(async () => ok({ text: "Sharma ji ka do hazaar chaar sau udhaar hai", language: "hi" }));
    const r = await transcribeWithGemini(wav(), { language: "hi", customers: ["Sharma ji", "Gupta aunty"] }, { GEMINI_API_KEY: " key-123 " }, fetchMock as unknown as typeof fetch);
    expect(r).toEqual({ text: "Sharma ji ka do hazaar chaar sau udhaar hai", language: "hi", duration: null, engine: "gemini:gemini-3.5-flash-lite" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("key-123");
    expect(headers.Authorization).toBeUndefined();
    expect(url).not.toContain("key=");
    const body = JSON.parse(String(init.body));
    const parts = body.contents[0].parts;
    expect(body.contents[0].role).toBe("user");
    expect(parts[0].text).toContain("Sharma ji, Gupta aunty");
    expect(parts[0].text).toContain("Roman script");
    expect(parts[1].inline_data).toEqual({ mime_type: "audio/wav", data: Buffer.from([1, 2, 3, 4, 5, 6]).toString("base64") });
    expect(body.generationConfig).toMatchObject({ temperature: 0, responseMimeType: "application/json" });
    expect(Object.keys(body.generationConfig.responseSchema.properties)).toEqual(["text", "language"]);
  });

  it("honours GEMINI_MODEL and accepts GOOGLE_API_KEY", async () => {
    const fetchMock = vi.fn(async () => ok({ text: "haan", language: "hi" }));
    await transcribeWithGemini(wav(), {}, { GOOGLE_API_KEY: "gk", GEMINI_MODEL: "gemini-custom" }, fetchMock as unknown as typeof fetch);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/models/gemini-custom:generateContent");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("gk");
  });

  it("falls back gemini-3.5-flash-lite -> gemini-flash-latest -> gemini-2.5-flash-lite on 404", async () => {
    const seen: string[] = [];
    const fetchMock = vi.fn(async (url: unknown) => {
      seen.push(String(url));
      return seen.length < 3 ? new Response('{"error":{"code":404,"message":"models/x is not found"}}', { status: 404 }) : ok({ text: "jama", language: "hi" });
    });
    const r = await transcribeWithGemini(wav(), {}, { GEMINI_API_KEY: "k" }, fetchMock as unknown as typeof fetch);
    expect(seen.map((u) => u.split("/models/")[1])).toEqual([
      "gemini-3.5-flash-lite:generateContent",
      "gemini-flash-latest:generateContent",
      "gemini-2.5-flash-lite:generateContent",
    ]);
    expect(r.engine).toBe("gemini:gemini-2.5-flash-lite");
    expect(seen.some((u) => u.includes("gemini-2.5-flash:"))).toBe(false);
  });

  it("reports when no model is available after all fallbacks", async () => {
    const fetchMock = vi.fn(async () => new Response("not found", { status: 404 }));
    await expect(transcribeWithGemini(wav(), {}, { GEMINI_API_KEY: "k" }, fetchMock as unknown as typeof fetch)).rejects.toMatchObject({ code: "upstream", status: 502 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("maps 429 to a friendly quota error (no retry)", async () => {
    const fetchMock = vi.fn(async () => new Response('{"error":{"status":"RESOURCE_EXHAUSTED"}}', { status: 429 }));
    const e = await transcribeWithGemini(wav(), {}, { GEMINI_API_KEY: "k" }, fetchMock as unknown as typeof fetch).catch((x) => x);
    expect(e).toBeInstanceOf(TranscriptionError);
    expect(e).toMatchObject({ code: "quota", status: 429 });
    expect(e.message).toMatch(/limit/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps 400 to bad_audio, 403 to upstream and network failures to network", async () => {
    const k = { GEMINI_API_KEY: "k" };
    await expect(transcribeWithGemini(wav(), {}, k, (async () => new Response("Invalid audio", { status: 400 })) as unknown as typeof fetch)).rejects.toMatchObject({ code: "bad_audio", status: 422 });
    await expect(transcribeWithGemini(wav(), {}, k, (async () => new Response("denied", { status: 403 })) as unknown as typeof fetch)).rejects.toMatchObject({ code: "upstream", status: 502 });
    await expect(transcribeWithGemini(wav(), {}, k, (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch)).rejects.toMatchObject({ code: "network", status: 502 });
  });

  it("throws not_configured without a key", async () => {
    await expect(transcribeWithGemini(wav(), {}, {}, vi.fn() as unknown as typeof fetch)).rejects.toMatchObject({ code: "not_configured", status: 503 });
  });
});

describe("parseGeminiResponse / prompt", () => {
  it("parses JSON, fenced JSON, language names and plain text", () => {
    const wrap = (t: string) => ({ candidates: [{ content: { parts: [{ text: t }] } }] });
    expect(parseGeminiResponse(wrap('{"text":" Ramesh ji ka kitna baaki hai? ","language":"hi"}'))).toEqual({ text: "Ramesh ji ka kitna baaki hai?", language: "hi" });
    expect(parseGeminiResponse(wrap('```json\n{"text":"haan","language":"Hindi"}\n```'))).toEqual({ text: "haan", language: "hi" });
    expect(parseGeminiResponse(wrap("Maine aath sau rupaye de diye"))).toEqual({ text: "Maine aath sau rupaye de diye", language: null });
    expect(parseGeminiResponse({})).toEqual({ text: "", language: null });
  });
  it("prompt asks for verbatim Hinglish, no translation, names and language hint", () => {
    const p = geminiPrompt(["Sharma ji"], "mr");
    expect(p).toMatch(/verbatim/i);
    expect(p).toMatch(/Do NOT translate/);
    expect(p).toContain("Sharma ji ka do hazaar chaar sau udhaar hai");
    expect(p).toContain("Known customer names");
    expect(p).toContain("Marathi");
    expect(geminiPrompt([], "auto")).not.toContain("Known customer names");
  });
});

describe("providerConfig order", () => {
  it("Gemini > OpenAI > Groq > none; mock only with MOCK_PROVIDERS=1", () => {
    expect(providerConfig({}).stt).toBe("none");
    expect(providerConfig({ MOCK_PROVIDERS: "1" }).stt).toBe("mock");
    expect(providerConfig({ MOCK_PROVIDERS: "0" }).stt).toBe("none");
    expect(providerConfig({ GROQ_API_KEY: "g" }).stt).toBe("groq-whisper-large-v3-turbo");
    expect(providerConfig({ GROQ_API_KEY: "g", OPENAI_API_KEY: "o" }).stt).toBe("openai-whisper-1");
    const all = providerConfig({ GROQ_API_KEY: "g", OPENAI_API_KEY: "o", GEMINI_API_KEY: "k" });
    expect(all).toMatchObject({ stt: "gemini", llm: "gemini", tts: "openai", sttModel: "gemini-3.5-flash-lite" });
    expect(providerConfig({ GEMINI_API_KEY: "   " }).stt).toBe("none");
    expect(providerConfig({ GEMINI_API_KEY: "k" }).tts).toBe("browser");
  });
  it("chatEndpoint uses Gemini's OpenAI-compatible endpoint first", () => {
    expect(chatEndpoint({ GEMINI_API_KEY: "k", OPENAI_API_KEY: "o" })).toEqual({ url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: "k", model: "gemini-3.5-flash-lite", provider: "gemini" });
    expect(chatEndpoint({ OPENAI_API_KEY: "o" })?.provider).toBe("openai");
    expect(chatEndpoint({})).toBeNull();
    expect(sttEndpoint({ GEMINI_API_KEY: "k" })).toBeNull();
  });
});

describe("encodeWav", () => {
  it("writes a valid 16 kHz mono 16-bit PCM RIFF header and clamped samples", () => {
    const pcm = new Float32Array([0, 1, -1, 0.5, 2, -2]);
    const buf = encodeWav(pcm, 16000);
    const v = new DataView(buf);
    const str = (o: number, n: number) => String.fromCharCode(...new Uint8Array(buf, o, n));
    expect(buf.byteLength).toBe(44 + pcm.length * 2);
    expect(str(0, 4)).toBe("RIFF");
    expect(v.getUint32(4, true)).toBe(36 + pcm.length * 2);
    expect(str(8, 4)).toBe("WAVE");
    expect(str(12, 4)).toBe("fmt ");
    expect(v.getUint32(16, true)).toBe(16);
    expect(v.getUint16(20, true)).toBe(1);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint32(28, true)).toBe(32000);
    expect(v.getUint16(32, true)).toBe(2);
    expect(v.getUint16(34, true)).toBe(16);
    expect(str(36, 4)).toBe("data");
    expect(v.getUint32(40, true)).toBe(pcm.length * 2);
    expect([0, 1, 2, 3, 4, 5].map((i) => v.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 16383, 32767, -32768]);
  });
});
