import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

const ENV_KEYS = ["OPENAI_API_KEY", "GROQ_API_KEY", "MOCK_PROVIDERS", "OPENAI_MODEL", "GROQ_MODEL"];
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
  it("returns 503 not_configured when no server key (browser Whisper is used instead)", async () => {
    const { POST } = await import("@/app/api/transcribe/route");
    const res = await POST(audioForm());
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "not_configured", engine: "browser-whisper" });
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
  it("reports browser Whisper + rules with no keys", async () => {
    const { GET } = await import("@/app/api/health/route");
    const j = await (await GET()).json();
    expect(j).toMatchObject({ ok: true, stt: { engine: "browser-whisper", server: false }, nlu: { engine: "rules" }, tts: { engine: "browser" }, mock: false });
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
