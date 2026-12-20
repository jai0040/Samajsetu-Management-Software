import Link from "next/link";
import { Plus, CalendarDays } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch, parsePage, pickSort } from "@/lib/search";
import { formatDateTime, istDayStartIso, istDayEndIso } from "@/lib/datetime";
import { formatNumber } from "@/lib/utils";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Toolbar, toolbarField } from "@/components/ui/toolbar";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { Flash } from "@/components/ui/flash";

export const metadata = { title: "Meetings" };
const PAGE_SIZE = 20;
const SORTS = ["starts_at", "title", "meeting_code"] as const;
type SP = { q?: string; status?: string; when?: string; from?: string; to?: string; show?: string; sort?: string; dir?: string; page?: string; msg?: string; err?: string };
const TONE = { scheduled: "brand", completed: "green", cancelled: "gray" } as const;

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole([...PEOPLE_ROLES]);
  const sp = await searchParams; const { t, locale } = await getT(); const supabase = await createClient();
  const q = sanitizeSearch(sp.q).toLowerCase(); const sort = pickSort(sp.sort, SORTS, "starts_at"); const dir = sp.dir === "asc" ? "asc" : "desc";
  const page = parsePage(sp.page); const archived = sp.show === "archived";
  const status = ["scheduled", "completed", "cancelled"].includes(sp.status ?? "") ? sp.status! : "";
  const when = ["upcoming", "past"].includes(sp.when ?? "") ? sp.when! : "";
  const fromIso = sp.from ? istDayStartIso(sp.from) : null; const toIso = sp.to ? istDayEndIso(sp.to) : null;

  let query = supabase.from("meeting_summary").select("id, meeting_code, title, starts_at, venue, status, archived_at, total_count, present_count", { count: "exact" });
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (q) query = query.ilike("search_text", `%${q}%`);
  if (status) query = query.eq("status", status);
  const nowIso = new Date().toISOString();
  if (when === "upcoming") query = query.gte("starts_at", nowIso); if (when === "past") query = query.lt("starts_at", nowIso);
  if (fromIso) query = query.gte("starts_at", fromIso); if (toIso) query = query.lte("starts_at", toIso);
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await query.order(sort, { ascending: dir === "asc" }).order("id").range(from, from + PAGE_SIZE - 1);
  const rows = data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title={t.meetings.title} actions={<LinkButton href="/meetings/new"><Plus className="h-4 w-4" />{t.meetings.add}</LinkButton>} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      <Toolbar t={t} action="/meetings" q={q} placeholder={t.meetings.searchPlaceholder} sort={sort} dir={dir}
        sortOptions={[{ value: "starts_at", label: t.meetings.date }, { value: "title", label: t.meetings.name }, { value: "meeting_code", label: t.meetings.code }]}>
        <select name="when" defaultValue={when} aria-label={t.meetings.when} className={toolbarField}><option value="">{t.meetings.anyTime}</option><option value="upcoming">{t.meetings.upcoming}</option><option value="past">{t.meetings.past}</option></select>
        <select name="status" defaultValue={status} aria-label={t.meetings.status} className={toolbarField}><option value="">{t.table.all}</option>{(["scheduled", "completed", "cancelled"] as const).map((s) => <option key={s} value={s}>{t.meetingStatus[s]}</option>)}</select>
        <input type="date" name="from" defaultValue={sp.from ?? ""} aria-label={t.meetings.from} className={toolbarField} />
        <input type="date" name="to" defaultValue={sp.to ?? ""} aria-label={t.meetings.to} className={toolbarField} />
        <select name="show" defaultValue={sp.show ?? ""} aria-label={t.table.showArchived} className={toolbarField}><option value="">{t.table.activeOnly}</option><option value="archived">{t.table.showArchived}</option></select>
      </Toolbar>
      <Card className="overflow-hidden">
        {error ? <p role="alert" className="p-6 text-sm text-red-600">{t.common.errorGeneric}</p>
        : rows.length === 0 ? <EmptyState icon={<CalendarDays className="h-5 w-5" />} title={q || status || when || sp.from || sp.to ? t.table.noResults : t.meetings.empty} />
        : (<>
          <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-ink-soft"><tr>
              <th className="px-4 py-3">{t.meetings.date}</th><th className="px-4 py-3">{t.meetings.name}</th><th className="hidden px-4 py-3 md:table-cell">{t.meetings.venue}</th>
              <th className="px-4 py-3">{t.meetings.status}</th><th className="px-4 py-3 text-right">{t.meetings.attendance}</th></tr></thead>
            <tbody className="divide-y divide-surface-line">
              {rows.map((m) => (
                <tr key={m.id} className="hover:bg-surface-muted/60">
                  <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{formatDateTime(m.starts_at, locale)}</td>
                  <td className="px-4 py-3"><Link href={`/meetings/${m.id}`} className="font-medium hover:text-brand-700">{m.title}</Link><div className="text-xs text-ink-soft">{m.meeting_code}</div></td>
                  <td className="hidden px-4 py-3 md:table-cell">{m.venue ?? "—"}</td>
                  <td className="px-4 py-3"><Badge tone={m.archived_at ? "gray" : TONE[m.status as keyof typeof TONE]}>{m.archived_at ? t.families.archivedBadge : t.meetingStatus[m.status as keyof typeof t.meetingStatus]}</Badge></td>
                  <td className="px-4 py-3 text-right font-semibold">{formatNumber(m.present_count ?? 0, locale)}<span className="font-normal text-ink-soft"> / {formatNumber(m.total_count ?? 0, locale)}</span></td>
                </tr>))}
            </tbody></table></div>
          <Pagination t={t} locale={locale} basePath="/meetings" params={{ q, status, when, from: sp.from, to: sp.to, show: sp.show, sort, dir }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} />
        </>)}
      </Card>
    </div>
  );
}
