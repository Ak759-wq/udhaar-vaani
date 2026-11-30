/** Interface label language. "both" (default) shows "Hinglish · English"; the shopkeeper can pick one. */
export type UiLang = "both" | "hi" | "en";

/** short=true: in bilingual mode show only the Hinglish text (for counts and small print). */
export function tr(mode: UiLang, hi: string, en: string, short = false): string {
  if (mode === "hi") return hi;
  if (mode === "en") return en;
  if (short) return hi;
  return hi === en ? hi : `${hi} · ${en}`;
}
