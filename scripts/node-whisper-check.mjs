// Sanity check that the same open-source Whisper model used in the browser transcribes a clip (Node, onnxruntime).
// Usage: ffmpeg -i clip.wav -ar 16000 -ac 1 -f f32le clip.f32 && node scripts/node-whisper-check.mjs clip.f32 hi [onnx-community/whisper-base]
import { pipeline, env } from "@huggingface/transformers";
import fs from "node:fs";
env.cacheDir = ".hf-cache";
const buf = fs.readFileSync(process.argv[2]);
const audio = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const t0 = Date.now();
const asr = await pipeline("automatic-speech-recognition", process.argv[4] || "onnx-community/whisper-base", { dtype: "q8" });
console.log("model loaded in", (Date.now() - t0) / 1000, "s");
const out = await asr(audio, { language: process.argv[3] || "hi", task: "transcribe" });
console.log("TRANSCRIPT:", JSON.stringify(out.text), "in", (Date.now() - t0) / 1000, "s");
