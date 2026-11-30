// End-to-end acceptance test (12 steps) in headless Chromium with a fake microphone.
// Requires a running server started with MOCK_PROVIDERS=1 (TEST MODE: transcription mocked at the API layer).
// Optional second URL: a server with NO keys, to check the "Voice key not set" state + typing fallback.
// Usage: node scripts/e2e.mjs http://127.0.0.1:3101 [http://127.0.0.1:3000]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://127.0.0.1:3101";
const plainBase = process.argv[3];
const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push(["PASS", name]); console.log("PASS", name); }
  catch (e) { results.push(["FAIL", name, e.message]); console.log("FAIL", name, e.message); throw e; }
};
const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["microphone"] });
const page = await ctx.newPage();
// record what the app uploads to /api/transcribe (Playwright can't read multipart Blob bodies)
await page.addInitScript(() => {
  const orig = window.fetch;
  window.fetch = async (input, init) => {
    if (String(input).includes("/api/transcribe") && init?.body instanceof FormData) {
      const a = init.body.get("audio");
      const v = new DataView(await a.slice(0, 44).arrayBuffer());
      const tag = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
      window.__lastUpload = { type: a.type, size: a.size, magic: tag(0) + "...." + tag(8), channels: v.getUint16(22, true), rate: v.getUint32(24, true), bits: v.getUint16(34, true) };
    }
    return orig(input, init);
  };
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const popups = [];
ctx.on("page", (p) => popups.push(p.url()));

const queue = (arr) => page.evaluate((a) => localStorage.setItem("uv:test-transcripts", JSON.stringify(a)), arr);
async function speakViaMic(holdMs = 1200, mic = "[data-testid=mic-button]") {
  await page.click(mic);
  await page.waitForFunction(() => document.querySelector("[data-testid=status-line]")?.textContent?.match(/Listening|Recording/));
  await page.waitForTimeout(holdMs);
  const stop = (await page.$("[data-testid=answer-mic]")) ? "[data-testid=answer-mic]" : "[data-testid=mic-button]";
  await page.click(stop);
}
const text = (sel) => page.textContent(sel);

try {
  await step("app loads with TEST MODE banner and engine chip", async () => {
    await page.goto(base + "/app", { waitUntil: "networkidle" });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "networkidle" });
    if (!(await page.textContent("body")).includes("TEST MODE")) throw new Error("no test-mode banner");
    await page.click("[data-testid=seed-demo]");
    await page.evaluate(() => { const k = "udhaar-vaani:v1"; const d = JSON.parse(localStorage.getItem(k)); d.settings.voiceOutput = false; localStorage.setItem(k, JSON.stringify(d)); });
    await page.reload({ waitUntil: "networkidle" });
  });
  await step("1-3. shopkeeper speaks credit -> uploaded as 16 kHz WAV -> customer+amount extracted", async () => {
    await queue(["Sharma ji ka do hazaar chaar sau udhaar hai", "haan", "Sharma ji ko yaad dila do", "Marathi mein", "haan bhej do"]);
    await speakViaMic();
    await page.waitForFunction(() => window.__lastUpload);
    const up = await page.evaluate(() => window.__lastUpload);
    if (up.type !== "audio/wav" || up.magic !== "RIFF....WAVE" || up.rate !== 16000 || up.channels !== 1 || up.bits !== 16) throw new Error("upload was not 16 kHz mono 16-bit WAV: " + JSON.stringify(up));
    await page.waitForSelector("[data-testid=confirm-card]", { timeout: 15000 });
    const amt = await text("[data-testid=confirm-amount]");
    if (amt.trim() !== "₹2,400") throw new Error("amount " + amt);
    const you = await page.$$eval("[data-testid=bubble-you]", (b) => b.map((x) => x.textContent));
    if (!you.at(-1).includes("Sharma ji ka do hazaar chaar sau udhaar hai")) throw new Error("transcript bubble missing");
    if (!(await page.$("[data-testid=lang-chip]"))) throw new Error("language chip missing");
  });
  await step("4-5. shopkeeper confirms by voice ('haan') -> ledger updated", async () => {
    await speakViaMic(900, "[data-testid=answer-mic]");
    await page.waitForSelector("[data-testid=result-card]");
    const r = await text("[data-testid=result-card]");
    if (!r.includes("₹2,400")) throw new Error(r);
  });
  await step("6-7. reminder requested by voice -> polite message generated, voice edit to Marathi", async () => {
    await speakViaMic();
    await page.waitForSelector("[data-testid=reminder-card]");
    let t = await text("[data-testid=reminder-text]");
    if (!t.includes("Namaste Sharma ji") || !t.includes("₹2,400")) throw new Error(t);
    await speakViaMic(900, "[data-testid=answer-mic]");
    await page.waitForFunction(() => document.querySelector("[data-testid=reminder-text]")?.textContent?.includes("नमस्कार"));
  });
  await step("8. shopkeeper approves delivery by voice ('haan bhej do') -> simulated delivery logged", async () => {
    await speakViaMic(900, "[data-testid=answer-mic]");
    await page.waitForSelector("[data-testid=result-card]");
    if (!(await text("[data-testid=result-card]")).includes("simulated")) throw new Error("not labelled simulated");
  });
  await step("9-11. customer replies by voice -> transcribed -> proposed balance (pending)", async () => {
    await queue(["Maine aath sau rupaye de diye", "haan"]);
    await page.click("[data-testid=record-customer-reply]");
    await page.waitForSelector("[data-testid=reply-mode]");
    await speakViaMic();
    await page.waitForSelector("[data-testid=claim-card]");
    if ((await text("[data-testid=claim-amount]")).trim() !== "−₹800") throw new Error("claim amt");
    if ((await text("[data-testid=claim-proposed]")).trim() !== "₹1,600") throw new Error("proposed");
    const bal = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("udhaar-vaani:v1")); return d.transactions.filter((t) => t.customerId === "cust_sharma").reduce((s, t) => s + (t.type === "credit" ? t.amountPaise : -t.amountPaise), 0); });
    if (bal !== 240000) throw new Error("claim was auto-applied! " + bal);
  });
  await step("12. shopkeeper verifies by voice -> ₹1,600 saved", async () => {
    await speakViaMic(900, "[data-testid=answer-mic]");
    await page.waitForSelector("[data-testid=result-card]");
    if (!(await text("[data-testid=result-card]")).includes("₹1,600")) throw new Error("not 1600");
  });
  await step("clarification: '800 ya 1800' asks and never guesses (typed fallback)", async () => {
    await page.click("[data-testid=show-type]").catch(() => {});
    await page.fill("[data-testid=typed-input]", "Ramesh ji ka 800 ya 1800 likho");
    await page.click("[data-testid=typed-send]");
    await page.waitForSelector("[data-testid=clarify-card]");
    if (!(await text("[data-testid=clarify-card]")).includes("Aapne ₹800 kaha ya ₹1,800?")) throw new Error("question");
    await page.click("[data-testid=clarify-option] >> nth=1");
    await page.waitForSelector("[data-testid=confirm-card]");
    if ((await text("[data-testid=confirm-amount]")).trim() !== "₹1,800") throw new Error("picked amount");
    await page.click("[data-testid=confirm-no]");
    await page.waitForSelector("[data-testid=result-card]");
  });
  await step("fuzzy name: 'Sarmaa ka 200 udhaar' -> 'Kya aap Sharma ji ki baat kar rahe hain?'", async () => {
    await page.fill("[data-testid=typed-input]", "Sarmaa ka 200 udhaar");
    await page.click("[data-testid=typed-send]");
    await page.waitForSelector("[data-testid=clarify-card]");
    if (!(await text("[data-testid=clarify-card]")).includes("Kya aap Sharma ji ki baat kar rahe hain?")) throw new Error("no fuzzy q");
    await page.fill("[data-testid=typed-input]", "nahi");
    await page.click("[data-testid=typed-send]");
    await page.waitForSelector("[data-testid=result-card]");
  });
  await step("balance query by voice", async () => {
    await queue(["Sharma ji ka kitna baaki hai?"]);
    await speakViaMic();
    await page.waitForFunction(() => document.querySelector("[data-testid=result-card]")?.textContent?.includes("₹1,600 baaki"));
  });
  await step("dashboard + profile reflect ledger", async () => {
    await page.goto(base + "/app/customers/cust_sharma", { waitUntil: "networkidle" });
    if ((await text("[data-testid=profile-balance]")).trim() !== "₹1,600") throw new Error("profile balance");
    const hist = await text("[data-testid=profile-history]");
    if (!hist.includes("verified claim")) throw new Error("no verified claim in history");
    await page.goto(base + "/app/dashboard", { waitUntil: "networkidle" });
    await page.waitForSelector("[data-testid=stat-outstanding]");
  });
  await step("WhatsApp click-to-chat opens wa.me with prefilled text", async () => {
    await page.goto(base + "/app?remind=cust_ramesh", { waitUntil: "networkidle" });
    await page.waitForSelector("[data-testid=reminder-card]");
    const [popup] = await Promise.all([ctx.waitForEvent("page"), page.click("[data-testid=send-whatsapp]")]);
    const u = popup.url();
    if (!u.includes("wa.me/919800000002") && !u.includes("api.whatsapp.com")) throw new Error(u);
  });
  await step("mic permission denied -> clear message + typing fallback", async () => {
    const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p2 = await c2.newPage();
    await p2.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError")); });
    await p2.goto(base + "/app", { waitUntil: "networkidle" });
    await p2.click("[data-testid=mic-button]");
    await p2.waitForSelector("[data-testid=error-card]");
    if (!(await p2.textContent("[data-testid=error-card]")).includes("permission denied")) throw new Error("msg");
    if (!(await p2.$("[data-testid=typed-input]"))) throw new Error("no typing fallback");
    await c2.close();
  });
  if (plainBase) await step("no key: main screen loads, mic shows 'Voice key not set', typing works", async () => {
    const c3 = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["microphone"] });
    const p3 = await c3.newPage();
    p3.on("pageerror", (e) => errors.push(e.message));
    await p3.goto(plainBase + "/app", { waitUntil: "networkidle" });
    await p3.waitForSelector("[data-testid=no-voice-key]");
    if (!(await p3.textContent("[data-testid=no-voice-key]")).includes("GEMINI_API_KEY")) throw new Error("no key message");
    if (!(await p3.textContent("[data-testid=engine-chip]")).includes("Voice key not set")) throw new Error("chip");
    await p3.click("[data-testid=seed-demo]");
    await p3.click("[data-testid=mic-button]");
    if ((await p3.textContent("[data-testid=status-line]")).includes("Listening")) throw new Error("recorded without a key");
    await p3.fill("[data-testid=typed-input]", "Ramesh ji ka kitna baaki hai?");
    await p3.click("[data-testid=typed-send]");
    await p3.waitForSelector("[data-testid=result-card]");
    if (!(await p3.textContent("[data-testid=result-card]")).includes("baaki")) throw new Error("typed balance");
    await c3.close();
  });
  if (errors.length) throw new Error("page errors: " + errors.join(" | "));
} catch (e) {
  await page.screenshot({ path: "e2e-failure.png" }).catch(() => {});
  console.error("E2E FAILED:", e.message);
  await browser.close();
  process.exit(1);
}
await browser.close();
console.log(`\nE2E: ${results.filter((r) => r[0] === "PASS").length}/${results.length} steps passed`);
