"use client";
/** MediaRecorder capture with mime negotiation (webm/opus -> mp4 for Safari) + live analyser for the waveform. */

export type MicErrorCode = "mic_denied" | "no_mic" | "unsupported" | "insecure" | "busy" | "unknown";

export class MicError extends Error {
  constructor(public code: MicErrorCode, message: string) {
    super(message);
  }
}

const CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/ogg;codecs=opus", "audio/aac"];

export function pickMimeType(isSupported: (t: string) => boolean = (t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)): string | null {
  for (const t of CANDIDATES) if (isSupported(t)) return t;
  return null;
}

export interface Recording {
  blob: Blob;
  mimeType: string;
  durationMs: number;
  peak: number; // 0..1 loudest level seen, used to reject silent recordings
}

export class VoiceRecorder {
  private rec: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;
  private peak = 0;
  private raf = 0;

  async start(): Promise<void> {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      if (typeof window !== "undefined" && !window.isSecureContext) throw new MicError("insecure", "Microphone needs HTTPS (or localhost).");
      throw new MicError("unsupported", "Is browser mein microphone recording supported nahi hai. Please type instead.");
    }
    if (typeof MediaRecorder === "undefined") throw new MicError("unsupported", "MediaRecorder not supported in this browser. Please type instead.");
    const mimeType = pickMimeType();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") throw new MicError("mic_denied", "Microphone permission denied. Browser settings mein mic allow karein, ya type karein.");
      if (name === "NotFoundError" || name === "OverconstrainedError") throw new MicError("no_mic", "Koi microphone nahi mila. Please connect a mic or type instead.");
      if (name === "NotReadableError") throw new MicError("busy", "Microphone kisi aur app mein busy hai.");
      throw new MicError("unknown", "Microphone start nahi hua.");
    }
    this.chunks = [];
    this.peak = 0;
    this.rec = mimeType ? new MediaRecorder(this.stream, { mimeType }) : new MediaRecorder(this.stream);
    this.rec.ondataavailable = (ev) => ev.data.size && this.chunks.push(ev.data);
    this.rec.start(250);
    this.startedAt = performance.now();
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      src.connect(this.analyser);
      const buf = new Uint8Array(this.analyser.fftSize);
      const tick = () => {
        if (!this.analyser) return;
        this.analyser.getByteTimeDomainData(buf);
        let m = 0;
        for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128) / 128);
        this.peak = Math.max(this.peak, m);
        this.raf = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      this.analyser = null;
    }
  }

  stop(): Promise<Recording> {
    return new Promise((resolve, reject) => {
      const rec = this.rec;
      if (!rec) return reject(new MicError("unknown", "Not recording"));
      rec.onstop = () => {
        const mimeType = rec.mimeType || "audio/webm";
        const blob = new Blob(this.chunks, { type: mimeType.split(";")[0] });
        const durationMs = performance.now() - this.startedAt;
        const peak = this.peak;
        this.cleanup();
        resolve({ blob, mimeType, durationMs, peak });
      };
      try {
        rec.stop();
      } catch {
        this.cleanup();
        reject(new MicError("unknown", "Recording failed"));
      }
    });
  }

  cancel() {
    try { this.rec?.stop(); } catch { /* ignore */ }
    this.cleanup();
  }

  private cleanup() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.analyser = null;
    this.rec = null;
    this.stream = null;
  }
}
