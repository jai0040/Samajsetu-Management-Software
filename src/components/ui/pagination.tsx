import Link from "next/link";
import type { Dictionary } from "@/locales/en";
import { formatNumber } from "@/lib/utils";

export function Pagination({ t, locale, basePath, params, page, pageSize, total }: {
  t: Dictionary; locale: "gu" | "en"; basePath: string; params: Record<string, string | undefined>; page: number; pageSize: number; total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => { const q = new URLSearchParams(); Object.entries(params).forEach(([k, v]) => v && k !== "page" && q.set(k, v)); q.set("page", String(p)); return `${basePath}?${q}`; };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1; const to = Math.min(total, page * pageSize);
  const btn = "inline-flex h-10 items-center rounded-lg border border-surface-line bg-white px-3.5 text-sm font-medium";
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-surface-line px-4 py-3 text-sm text-ink-soft sm:flex-row">
      <span>{t.table.rowsPerPage} {formatNumber(from, locale)}–{formatNumber(to, locale)} {t.table.of} {formatNumber(total, locale)}</span>
      <div className="flex items-center gap-2">
        {page > 1 ? <Link className={`${btn} hover:bg-surface-muted`} href={href(page - 1)}>{t.table.prev}</Link> : <span className={`${btn} opacity-40`}>{t.table.prev}</span>}
        <span>{t.table.page} {formatNumber(page, locale)} / {formatNumber(pages, locale)}</span>
        {page < pages ? <Link className={`${btn} hover:bg-surface-muted`} href={href(page + 1)}>{t.table.next}</Link> : <span className={`${btn} opacity-40`}>{t.table.next}</span>}
      </div>
    </div>
  );
}
