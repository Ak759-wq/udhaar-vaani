/// <reference lib="webworker" />
/**
 * In-browser Whisper (open-source multilingual model) via transformers.js.
 * Runs on WebGPU when available, otherwise WASM. Model files are cached by the browser after first download.
 */
import { pipeline, env, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

env.allowLocalModels = false;
env.useBrowserCache = true;

let asr: AutomaticSpeechRecognitionPipeline | null = null;
let loadedModel = "";
let device: "webgpu" | "wasm" = "wasm";

async function hasWebGPU(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    if (!gpu) return false;
    return !!(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function load(model: string) {
  if (asr && loadedModel === model) return;
  device = (await hasWebGPU()) ? "webgpu" : "wasm";
  const dtype = device === "webgpu" ? { encoder_model: "fp32", decoder_model_merged: "q4" } : "q8";
  // cast: transformers.js pipeline() overloads are too complex for tsc to infer here
  const makePipeline = pipeline as unknown as (task: string, model: string, opts: Record<string, unknown>) => Promise<unknown>;
  asr = (await makePipeline("automatic-speech-recognition", model, {
    device,
    dtype,
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number; progress?: number }) => {
      self.postMessage({ type: "progress", ...p });
    },
  })) as AutomaticSpeechRecognitionPipeline;
  loadedModel = model;
}

self.onmessage = async (ev: MessageEvent) => {
  const msg = ev.data as { id: number; type: "load" | "transcribe"; model: string; audio?: Float32Array; language?: string };
  try {
    await load(msg.model);
    if (msg.type === "load") {
      self.postMessage({ id: msg.id, type: "ready", device });
      return;
    }
    const lang = msg.language && msg.language !== "auto" ? (msg.language === "bho" ? "hi" : msg.language) : undefined;
    const out = (await asr!(msg.audio!, {
      ...(lang ? { language: lang } : {}),
      task: "transcribe",
      chunk_length_s: 30,
      return_timestamps: false,
    } as never)) as { text: string } | { text: string }[];
    const text = Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text;
    self.postMessage({ id: msg.id, type: "result", text: text.trim(), device, language: lang ?? null });
  } catch (e) {
    self.postMessage({ id: msg.id, type: "error", message: (e as Error)?.message ?? String(e) });
  }
};
