import Link from "next/link";
import { Search } from "lucide-react";
import type { ReactNode } from "react";
import type { Dictionary } from "@/locales/en";
import { Card } from "./card";

const field = "h-11 rounded-lg border border-surface-line bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200";

/** Plain GET form: filters live in the URL, work without JS, and are bookmarkable. */
export function Toolbar({ t, action, q, placeholder, hidden, sortOptions, sort, dir, children }: {
  t: Dictionary; action: string; q: string; placeholder: string; hidden?: Record<string, string | undefined>;
  sortOptions: { value: string; label: string }[]; sort: string; dir: string; children?: ReactNode;
}) {
  return (
    <Card className="p-4">
      <form action={action} method="get" className="flex flex-col gap-3 lg:flex-row lg:items-end">
        {Object.entries(hidden ?? {}).map(([k, v]) => v ? <input key={k} type="hidden" name={k} value={v} /> : null)}
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
          <input name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} maxLength={60} className={`${field} w-full pl-9`} />
        </div>
        {children}
        <select name="sort" defaultValue={sort} aria-label={t.table.sortBy} className={field}>{sortOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <select name="dir" defaultValue={dir} aria-label={t.table.direction} className={field}><option value="asc">{t.table.asc}</option><option value="desc">{t.table.desc}</option></select>
        <div className="flex gap-2">
          <button type="submit" className="h-11 rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">{t.table.filter}</button>
          <Link href={action} className="inline-flex h-11 items-center rounded-lg border border-surface-line bg-white px-4 text-sm font-semibold hover:bg-surface-muted">{t.table.reset}</Link>
        </div>
      </form>
    </Card>
  );
}
export const toolbarField = field;
