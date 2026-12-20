import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
const tones = { brand: "bg-brand-50 text-brand-700", green: "bg-emerald-50 text-emerald-700", gray: "bg-stone-100 text-stone-600", red: "bg-red-50 text-red-700" };
export function Badge({ tone = "brand", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}
