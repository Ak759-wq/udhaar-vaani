import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

const ENV_KEYS = ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_MODEL", "OPENAI_API_KEY", "GROQ_API_KEY", "MOCK_PROVIDERS", "OPENAI_MODEL", "GROQ_MODEL"];
const saved: Record<string, string | undefined> = {};
beforeEach(() => { for (const k of ENV_KEYS) { saved[k] = process.env[k]; delete process.env[k]; } });
afterEach(() => { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function audioForm(extra: Record<string, string> = {}, size = 4000, type = "audio/webm") {
  const f = new FormData();
  f.append("audio", new Blob([new Uint8Array(size)], { type }), "speech.webm");
  for (const [k, v] of Object.entries(extra)) f.append(k, v);
  return new Request("http://x/api/transcribe", { method: "POST", body: f });
}

describe("/api/transcribe", () => {
  it("returns 503 not_configured with a clear GEMINI_API_KEY message when no key is set", async () => {
    const { POST } = await import("@/app/api/transcribe/route");
    const res = await POST(audioForm());
    expect(res.status).toBe(503);
    const j = await res.json();
    expect(j).toMatchObject({ error: "not_configured", engine: "none" });
    expect(j.message).toContain("GEMINI_API_KEY");
  });

  it("uses Google Gemini first when GEMINI_API_KEY is set (even with OpenAI/Groq keys)", async () => {
    process.env.GEMINI_API_KEY = "g-key"; process.env.OPENAI_API_KEY = "o"; process.env.GROQ_API_KEY = "q";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ text: "Sharma ji ka do hazaar chaar sau udhaar hai", language: "hi" }) }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { POST } = await import("@/app/api/transcribe/route");
    const res = await POST(audioForm({ language: "hi", customers: "Sharma ji" }, 4000, "audio/wav"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ text: "Sharma ji ka do hazaar chaar sau udhaar hai", language: "hi", engine: "gemini:gemini-3.5-flash-lite" });
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toContain("generativelanguage.googleapis.com");
  });

  it("maps Gemini 429 to a friendly quota error and empty speech to 422", async () => {
    process.env.GEMINI_API_KEY = "g";
    const { POST } = await import("@/app/api/transcribe/route");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("RESOURCE_EXHAUSTED", { status: 429 })));
    const r = await POST(audioForm({}, 4000, "audio/wav"));
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: "quota" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"text":"","language":null}' }] } }] }), { status: 200 })));
    const r2 = await POST(audioForm({}, 4000, "audio/wav"));
    expect(r2.status).toBe(422);
    expect(await r2.json()).toMatchObject({ error: "empty" });
  });

  it("sends multipart with model=whisper-1 to OpenAI /v1/audio/transcriptions", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ text: "Sharma ji ka do hazaar chaar sau udhaar hai", language: "hindi", duration: 2.1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { POST } = await import("@/app/api/transcribe/route");
    const res = await POST(audioForm({ language: "hi", customers: "Sharma ji|Ramesh ji" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ text: "Sharma ji ka do hazaar chaar sau udhaar hai", language: "hi", engine: "whisper-1" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
    const body = init.body as FormData;
    expect(body.get("model")).toBe("whisper-1");
    expect(body.get("response_format")).toBe("verbose_json");
    expect(body.get("language")).toBe("hi");
    expect(String(body.get("prompt"))).toContain("Sharma ji");
    expect(body.get("file")).toBeInstanceOf(Blob);
  });

  it("uses Groq whisper-large-v3-turbo when only GROQ_API_KEY is set", async () => {
    process.env.GROQ_API_KEY = "gsk-test";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ text: "haan", language: "Hindi" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { POST } = await import("@/app/api/transcribe/route");
    const res = await POST(audioForm());
    expect(res.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
    expect((init.body as FormData).get("model")).toBe("whisper-large-v3-turbo");
  });

  it("OpenAI takes priority over Groq", async () => {
    process.env.GROQ_API_KEY = "g"; process.env.OPENAI_API_KEY = "o";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ text: "haan" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { POST } = await import("@/app/api/transcribe/route");
    await POST(audioForm());
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toContain("api.openai.com");
  });

  it("rejects too-short audio, unsupported formats and maps upstream/network errors", async () => {
    process.env.OPENAI_API_KEY = "sk";
    const { POST } = await import("@/app/api/transcribe/route");
    expect((await POST(audioForm({}, 100))).status).toBe(422);
    expect((await POST(audioForm({}, 4000, "image/png"))).status).toBe(415);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    expect((await POST(audioForm())).status).toBe(502);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network"); }));
    expect((await POST(audioForm())).status).toBe(502);
  });

  it("mock mode is only active with MOCK_PROVIDERS=1 and labelled", async () => {
    process.env.MOCK_PROVIDERS = "1";
    const { POST } = await import("@/app/api/transcribe/route");
    const res = await POST(audioForm({ mockTranscript: "haan" }));
    expect(await res.json()).toMatchObject({ text: "haan", mock: true });
  });
});

describe("/api/health", () => {
  it("starts with no keys: stt not configured, rules NLU, browser TTS", async () => {
    const { GET } = await import("@/app/api/health/route");
    const j = await (await GET()).json();
    expect(j).toMatchObject({ ok: true, stt: { engine: "none", server: false, configured: false }, nlu: { engine: "rules" }, tts: { engine: "browser" }, keys: { gemini: false }, mock: false });
    expect(j.stt.label).toContain("GEMINI_API_KEY");
  });
  it("reports Google Gemini speech-to-text when GEMINI_API_KEY (or GOOGLE_API_KEY) is set", async () => {
    process.env.GOOGLE_API_KEY = "g";
    const { GET } = await import("@/app/api/health/route");
    const j = await (await GET()).json();
    expect(j).toMatchObject({ stt: { engine: "gemini", model: "gemini-3.5-flash-lite", configured: true }, nlu: { engine: "gemini" }, keys: { gemini: true } });
    expect(j.stt.label).toBe("Google Gemini speech-to-text (gemini-3.5-flash-lite) · server");
  });
  it("reports whisper-1 when OpenAI key present", async () => {
    process.env.OPENAI_API_KEY = "sk";
    const { GET } = await import("@/app/api/health/route");
    expect((await (await GET()).json()).stt.engine).toBe("openai-whisper-1");
  });
});

describe("/api/understand", () => {
  const req = (b: unknown) => new Request("http://x/api/understand", { method: "POST", body: JSON.stringify(b), headers: { "content-type": "application/json" } });
  it("works with no keys via the rule engine", async () => {
    const { POST } = await import("@/app/api/understand/route");
    const j = await (await POST(req({ text: "Sharma ji ka do hazaar chaar sau udhaar hai", customers: ["Sharma ji"] }))).json();
    expect(j.engine).toBe("rules");
    expect(j.nlu).toMatchObject({ intent: "add_credit", customer: "Sharma ji", amount: 2400 });
  });
  it("uses Groq gpt-oss-20b JSON when GROQ_API_KEY set and returns rules alongside", async () => {
    process.env.GROQ_API_KEY = "g";
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ intent: "add_credit", customer: "Sharma ji", amount: 2400, date: null, language: "hi", confidence: 0.95, ambiguities: [], clarifying_question: null }) } }] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { POST } = await import("@/app/api/understand/route");
    const j = await (await POST(req({ text: "Sharma ji ka do hazaar chaar sau udhaar hai", customers: ["Sharma ji"] }))).json();
    expect(j.engine).toBe("groq");
    expect(j.nlu.amount).toBe(2400);
    expect(j.rules.amount).toBe(2400);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(JSON.parse(String(init.body)).model).toBe("openai/gpt-oss-20b");
  });
  it("uses Gemini's OpenAI-compatible endpoint first, validated by rules", async () => {
    process.env.GEMINI_API_KEY = "gk"; process.env.OPENAI_API_KEY = "o";
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ intent: "check_balance", customer: "Ramesh ji", amount: null, date: null, language: "hi", confidence: 0.9, ambiguities: [], clarifying_question: null }) } }] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { POST } = await import("@/app/api/understand/route");
    const j = await (await POST(req({ text: "Ramesh ji ka kitna baaki hai", customers: ["Ramesh ji"] }))).json();
    expect(j.engine).toBe("gemini");
    expect(j.rules.intent).toBe("check_balance");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer gk");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ model: "gemini-3.5-flash-lite", response_format: { type: "json_object" } });
  });
  it("falls back to rules when the LLM fails", async () => {
    process.env.OPENAI_API_KEY = "o";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 500 })));
    const { POST } = await import("@/app/api/understand/route");
    const j = await (await POST(req({ text: "Ramesh ji ka kitna baaki hai", customers: ["Ramesh ji"] }))).json();
    expect(j).toMatchObject({ engine: "rules", fallback: true });
    expect(j.nlu.intent).toBe("check_balance");
  });
});

describe("/api/speak + /api/reminder", () => {
  it("501 without keys so the browser voices are used", async () => {
    const { POST } = await import("@/app/api/speak/route");
    expect((await POST(new Request("http://x", { method: "POST", body: "{}" }))).status).toBe(501);
    const r = await import("@/app/api/reminder/route");
    expect((await r.POST(new Request("http://x", { method: "POST", body: JSON.stringify({ draft: "x" }) }))).status).toBe(501);
  });
  it("reminder polish keeps the original if the amount changed", async () => {
    process.env.GROQ_API_KEY = "g";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "Namaste, ₹9,999 dijiye" } }] }), { status: 200 })));
    const r = await import("@/app/api/reminder/route");
    const j = await (await r.POST(new Request("http://x", { method: "POST", body: JSON.stringify({ draft: "orig ₹2,400", amountText: "₹2,400" }) }))).json();
    expect(j).toMatchObject({ text: "orig ₹2,400", polished: false });
  });
});
