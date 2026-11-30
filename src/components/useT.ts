"use client";
import { useAppData, useHydrated } from "@/lib/store";
import { tr, type UiLang } from "@/lib/i18n";

/** t("Udhaar likho", "Add credit") -> follows the shopkeeper's interface-language setting. */
export function useT(): { t: (hi: string, en: string, short?: boolean) => string; mode: UiLang } {
  const data = useAppData();
  const hydrated = useHydrated();
  const mode: UiLang = hydrated ? data.settings.uiLang ?? "both" : "both";
  return { t: (hi, en, short) => tr(mode, hi, en, short), mode };
}
