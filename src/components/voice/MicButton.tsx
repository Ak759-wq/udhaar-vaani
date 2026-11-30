"use client";
import { Loader2, Mic, Square, WifiOff } from "lucide-react";
import { useEffect, useRef } from "react";

export type MicVisual = "idle" | "listening" | "processing" | "disabled" | "offline";

export function MicButton({ state, onPress, label }: { state: MicVisual; onPress: () => void; label: string }) {
  const listening = state === "listening";
  const processing = state === "processing";
  const off = state === "offline";
  return (
    <div className="relative flex h-[200px] w-[200px] items-center justify-center md:h-[232px] md:w-[232px]">
      {!off && <span className="glow absolute inset-0 rounded-full" style={{ background: "radial-gradient(circle, rgb(79 122 90 / 0.28) 0%, rgb(220 235 220 / 0.35) 45%, transparent 70%)" }} aria-hidden />}
      {listening && (
        <>
          <span className="pulse-ring absolute inset-6 rounded-full bg-leaf/35" />
          <span className="pulse-ring delay absolute inset-6 rounded-full bg-leaf/30" />
          <span className="pulse-ring delay2 absolute inset-6 rounded-full bg-leaf/25" />
        </>
      )}
      {!listening && !processing && !off && <span className="breathe absolute inset-5 rounded-full bg-mint/80 ring-1 ring-forest/5" />}
      {processing && (
        <svg className="absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] animate-spin [animation-duration:2.4s]" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="46" fill="none" stroke="#4f7a5a" strokeWidth="2.5" strokeDasharray="60 230" strokeLinecap="round" />
        </svg>
      )}
      <button
        type="button"
        onClick={onPress}
        disabled={state === "disabled" || processing}
        aria-label={label}
        aria-pressed={listening}
        data-testid="mic-button"
        className={`relative z-10 flex h-[132px] w-[132px] items-center justify-center rounded-full text-ivory shadow-[0_18px_40px_-10px_rgba(31,59,44,0.55)] transition active:scale-95 md:h-[152px] md:w-[152px] ${
          listening ? "bg-rose" : off ? "bg-muted" : "bg-forest hover:bg-forest-2"
        } disabled:cursor-not-allowed disabled:opacity-80`}
      >
        <span className="absolute inset-2 rounded-full border border-ivory/15" />
        {off ? <WifiOff className="h-12 w-12" strokeWidth={1.8} aria-hidden /> : processing ? <Loader2 className="h-12 w-12 animate-spin" aria-hidden /> : listening ? <Square className="h-11 w-11 fill-current" aria-hidden /> : <Mic className="h-14 w-14" strokeWidth={1.8} aria-hidden />}
      </button>
    </div>
  );
}

/** Live waveform from the recorder's AnalyserNode; gentle idle line when not listening. */
export function Waveform({ analyser, active }: { analyser: AnalyserNode | null; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const bars = 42;
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const smooth = new Array(bars).fill(0.06);
    const draw = (t: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (analyser && data && active) analyser.getByteFrequencyData(data);
      const gap = 4;
      const bw = (w - gap * (bars - 1)) / bars;
      for (let i = 0; i < bars; i++) {
        let v: number;
        if (analyser && data && active) {
          const idx = Math.floor((i / bars) * data.length * 0.55);
          v = Math.max(0.06, data[idx] / 255);
        } else {
          v = 0.07 + 0.05 * Math.sin(t / 600 + i * 0.45);
        }
        smooth[i] += (v - smooth[i]) * 0.35;
        const bh = Math.max(4, smooth[i] * h);
        const x = i * (bw + gap);
        const y = (h - bh) / 2;
        ctx.fillStyle = active ? (i % 3 === 0 ? "#4f7a5a" : "#1f3b2c") : "rgba(31,59,44,0.22)";
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, bw / 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [analyser, active]);
  return <canvas ref={ref} className="h-14 w-full max-w-[340px]" aria-hidden data-testid="waveform" />;
}
