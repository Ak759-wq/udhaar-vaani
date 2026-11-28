"use client";
/** Manager for the in-browser Whisper web worker. */

export type WhisperSize = "base" | "small";
export const WHISPER_MODELS: Record<WhisperSize, { id: string; label: string; approxMB: number }> = {
  base: { id: "onnx-community/whisper-base", label: "Whisper base (fast)", approxMB: 80 },
  small: { id: "onnx-community/whisper-small", label: "Whisper small (more accurate)", approxMB: 250 },
};

export interface DownloadProgress { loaded: number; total: number; file?: string; done: boolean }

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (v: { text: string; device: string; language: string | null }) => void; reject: (e: Error) => void }>();
const progressListeners = new Set<(p: DownloadProgress) => void>();
const fileProgress = new Map<string, { loaded: number; total: number }>();
let readyModel: string | null = null;

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (ev: MessageEvent) => {
    const m = ev.data;
    if (m.type === "progress") {
      if (m.file && typeof m.total === "number" && m.total > 0) fileProgress.set(m.file, { loaded: m.loaded ?? 0, total: m.total });
      let loaded = 0, total = 0;
      fileProgress.forEach((f) => { loaded += f.loaded; total += f.total; });
      const p: DownloadProgress = { loaded, total, file: m.file, done: m.status === "ready" };
      progressListeners.forEach((l) => l(p));
      return;
    }
    const h = pending.get(m.id);
    if (!h) return;
    pending.delete(m.id);
    if (m.type === "error") h.reject(new Error(m.message));
    else h.resolve({ text: m.text ?? "", device: m.device, language: m.language ?? null });
  };
  worker.onerror = (e) => {
    pending.forEach((h) => h.reject(new Error(e.message || "Whisper worker crashed")));
    pending.clear();
    worker = null;
  };
  return worker;
}

export function onDownloadProgress(cb: (p: DownloadProgress) => void): () => void {
  progressListeners.add(cb);
  return () => progressListeners.delete(cb);
}

function call(msg: Record<string, unknown>, transfer: Transferable[] = []) {
  const id = ++seq;
  return new Promise<{ text: string; device: string; language: string | null }>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ ...msg, id }, transfer);
  });
}

export async function loadBrowserWhisper(size: WhisperSize): Promise<string> {
  const model = WHISPER_MODELS[size].id;
  const r = await call({ type: "load", model });
  readyModel = model;
  if (typeof localStorage !== "undefined") localStorage.setItem("uv:whisper-cached", model);
  return r.device;
}

export function isModelReady(size: WhisperSize): boolean {
  return readyModel === WHISPER_MODELS[size].id;
}

export function wasModelDownloadedBefore(size: WhisperSize): boolean {
  return typeof localStorage !== "undefined" && localStorage.getItem("uv:whisper-cached") === WHISPER_MODELS[size].id;
}

export async function transcribeInBrowser(pcm: Float32Array, size: WhisperSize, language: string) {
  const model = WHISPER_MODELS[size].id;
  const r = await call({ type: "transcribe", model, audio: pcm, language }, [pcm.buffer]);
  readyModel = model;
  return r;
}
