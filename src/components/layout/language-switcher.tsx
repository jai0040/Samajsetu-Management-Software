"use client";
import { useTransition } from "react";
import { setLocale } from "@/lib/i18n/actions";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function LanguageSwitcher() {
  const { locale, t } = useI18n();
  const [pending, start] = useTransition();
  const opts = [{ v: "gu", l: "ગુ" }, { v: "en", l: "EN" }] as const;
  return (
    <div role="group" aria-label={t.common.language} className={cn("flex rounded-lg border border-surface-line bg-white p-0.5", pending && "opacity-60")}>
      {opts.map((o) => (
        <button key={o.v} type="button" aria-pressed={locale === o.v} disabled={pending}
          onClick={() => start(() => setLocale(o.v))}
          className={cn("h-9 min-w-10 rounded-md px-2.5 text-sm font-semibold transition-colors",
            locale === o.v ? "bg-brand-600 text-white" : "text-ink-soft hover:bg-surface-muted")}>
          {o.l}
        </button>
      ))}
    </div>
  );
}
