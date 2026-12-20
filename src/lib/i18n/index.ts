import { cookies } from "next/headers";
import { en, type Dictionary } from "@/locales/en";
import { gu } from "@/locales/gu";
import type { Locale } from "@/types";

export const LOCALES: Locale[] = ["gu", "en"];
export const DEFAULT_LOCALE: Locale = "gu";
export const LOCALE_COOKIE = "samajsetu_locale";
const dictionaries: Record<Locale, Dictionary> = { gu, en };

export function isLocale(v: unknown): v is Locale { return v === "gu" || v === "en"; }

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
}
export function getDictionary(locale: Locale): Dictionary { return dictionaries[locale]; }
export async function getT() {
  const locale = await getLocale();
  return { locale, t: getDictionary(locale) };
}
