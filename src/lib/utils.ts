import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...i: ClassValue[]) => twMerge(clsx(i));

/** INR formatter; Indian digit grouping in both languages. */
export function formatINR(value: number, locale: "gu" | "en" = "en") {
  return new Intl.NumberFormat(locale === "gu" ? "gu-IN" : "en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
}
export function formatNumber(value: number, locale: "gu" | "en" = "en") {
  return new Intl.NumberFormat(locale === "gu" ? "gu-IN" : "en-IN").format(value);
}
