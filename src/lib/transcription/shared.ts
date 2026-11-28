/** Helpers shared by browser and server transcription. */
const NAME_TO_CODE: Record<string, string> = {
  hindi: "hi", marathi: "mr", tamil: "ta", english: "en", bhojpuri: "bho", urdu: "hi", nepali: "hi", bengali: "bn", gujarati: "gu", punjabi: "pa", telugu: "te", kannada: "kn",
};

export function languageNameToCode(lang: string | null): string | null {
  if (!lang) return null;
  const l = lang.toLowerCase().trim();
  return NAME_TO_CODE[l] ?? (l.length <= 3 ? l : null);
}

/** Vocabulary hint for Whisper: Hinglish khata words + the shop's customer names. */
export function whisperPrompt(customers: string[]): string {
  const names = customers.slice(0, 30).join(", ");
  return `Kirana khata: udhaar, baaki, jama, hisaab, rupaye, sau, hazaar, dedh sau, dhai hazaar, saade teen sau, yaad dila do, haan, nahi.${names ? " Grahak: " + names + "." : ""}`;
}

export const LANG_LABEL: Record<string, string> = { hi: "Hindi", mr: "Marathi", ta: "Tamil", en: "English", bho: "Bhojpuri" };
