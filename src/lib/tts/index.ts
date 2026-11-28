"use client";
/** Speech output: OpenAI TTS via /api/speak when a server key exists, else browser speechSynthesis. */
const BCP47: Record<string, string> = { hi: "hi-IN", bho: "hi-IN", mr: "mr-IN", ta: "ta-IN", en: "en-IN" };

let currentAudio: HTMLAudioElement | null = null;

export function stopSpeaking() {
  currentAudio?.pause();
  currentAudio = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}

function pickVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const tag = BCP47[lang] ?? "hi-IN";
  return (
    voices.find((v) => v.lang === tag) ??
    voices.find((v) => v.lang.startsWith(tag.slice(0, 2))) ??
    voices.find((v) => v.lang === "en-IN") ??
    null
  );
}

function browserSpeak(text: string, lang: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = BCP47[lang] ?? "hi-IN";
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = 0.95;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    setTimeout(resolve, Math.min(20000, 1500 + text.length * 90)); // safety
  });
}

export async function speak(text: string, lang = "hi", useServer = false): Promise<void> {
  if (!text) return;
  stopSpeaking();
  if (useServer) {
    try {
      const res = await fetch("/api/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang }) });
      if (res.ok) {
        const url = URL.createObjectURL(await res.blob());
        const a = new Audio(url);
        currentAudio = a;
        await new Promise<void>((resolve) => {
          a.onended = () => resolve();
          a.onerror = () => resolve();
          a.play().catch(() => resolve());
        });
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      /* fall back */
    }
  }
  await browserSpeak(text, lang);
}
