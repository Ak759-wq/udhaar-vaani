// Real (unmocked) in-browser Whisper test: Chromium's fake mic plays a generated speech WAV,
// the app records it with MediaRecorder and transcribes it with open-source Whisper in a web worker.
// Usage: node scripts/real-whisper.mjs <baseUrl> <wavPath> [userDataDir]
import { chromium } from "playwright";
const [base = "http://127.0.0.1:3000", wav = "/tmp/hi.wav", udd = "/tmp/uv-chrome"] = process.argv.slice(2);
// Sandbox networks may only reach huggingface.co through an authenticated HTTPS proxy that does not
// send a 407 challenge. Run a tiny local relay that adds Proxy-Authorization and lets loopback through.
import http from "node:http";
import net from "node:net";
let proxy;
if (process.env.HTTPS_PROXY) {
  const up = new URL(process.env.HTTPS_PROXY);
  const auth = "Basic " + Buffer.from(`${decodeURIComponent(up.username)}:${decodeURIComponent(up.password)}`).toString("base64");
  const relay = http.createServer((req, res) => {
    const target = new URL(req.url);
    const fwd = http.request({ host: target.hostname, port: target.port || 80, path: target.pathname + target.search, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    fwd.on("error", () => res.destroy());
    req.pipe(fwd);
  });
  relay.on("connect", (req, client, head) => {
    const upstream = net.connect(Number(up.port || 80), up.hostname, () => {
      upstream.write(`CONNECT ${req.url} HTTP/1.1\r\nHost: ${req.url}\r\nProxy-Authorization: ${auth}\r\n\r\n`);
    });
    let buf = Buffer.alloc(0);
    const onData = (d) => {
      buf = Buffer.concat([buf, d]);
      const i = buf.indexOf("\r\n\r\n");
      if (i < 0) return;
      upstream.off("data", onData);
      client.write(buf.subarray(0, i + 4));
      if (buf.length > i + 4) client.write(buf.subarray(i + 4));
      if (head?.length) upstream.write(head);
      upstream.pipe(client); client.pipe(upstream);
    };
    upstream.on("data", onData);
    upstream.on("error", () => client.destroy());
    client.on("error", () => upstream.destroy());
  });
  await new Promise((r) => relay.listen(8899, "127.0.0.1", r));
  relay.unref();
  proxy = { server: "http://127.0.0.1:8899" };
}
const ctx = await chromium.launchPersistentContext(udd, {
  headless: true,
  proxy,
  ignoreHTTPSErrors: !!proxy,
  viewport: { width: 1280, height: 860 },
  permissions: ["microphone"],
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`, "--enable-unsafe-webgpu"],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on("console", (m) => { if (/error|whisper/i.test(m.text())) console.log("console:", m.text().slice(0, 200)); });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto(base + "/app", { waitUntil: "networkidle" });
await page.evaluate(() => {
  const k = "udhaar-vaani:v1";
  const d = JSON.parse(localStorage.getItem(k) || "null");
  if (!d || !d.seeded) return;
  d.settings.voiceOutput = false; localStorage.setItem(k, JSON.stringify(d));
});
if (await page.$("[data-testid=seed-demo]")) {
  await page.click("[data-testid=seed-demo]");
  await page.evaluate(() => { const k = "udhaar-vaani:v1"; const d = JSON.parse(localStorage.getItem(k)); d.settings.voiceOutput = false; localStorage.setItem(k, JSON.stringify(d)); });
  await page.reload({ waitUntil: "networkidle" });
}
const t0 = Date.now();
await page.click("[data-testid=mic-button]");
await page.waitForTimeout(4200);
await page.click("[data-testid=mic-button]");
const deadline = Date.now() + 95_000;
let last = "";
while (Date.now() < deadline) {
  const s = await page.evaluate(() => ({
    status: document.querySelector("[data-testid=status-line]")?.textContent,
    prog: document.querySelector("[data-testid=model-progress]")?.textContent,
    you: [...document.querySelectorAll("[data-testid=bubble-you]")].map((b) => b.textContent).pop(),
    err: document.querySelector("[data-testid=error-card]")?.textContent,
    confirm: document.querySelector("[data-testid=confirm-card]")?.textContent,
    clarify: document.querySelector("[data-testid=clarify-card]")?.textContent,
  }));
  const line = `${s.status} | ${s.prog ?? ""}`;
  if (line !== last) { console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, line); last = line; }
  if (s.you || s.err) {
    console.log("TRANSCRIPT BUBBLE:", s.you);
    console.log("ERROR:", s.err ?? "-");
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => ({
      confirm: document.querySelector("[data-testid=confirm-card]")?.textContent,
      clarify: document.querySelector("[data-testid=clarify-card]")?.textContent,
      result: document.querySelector("[data-testid=result-card]")?.textContent,
    }));
    console.log("NEXT STEP:", JSON.stringify(after));
    await page.screenshot({ path: process.env.SHOT ?? "/tmp/real-whisper.png" });
    break;
  }
  await page.waitForTimeout(1000);
}
await ctx.close();
