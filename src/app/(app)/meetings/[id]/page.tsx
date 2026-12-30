import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Archive, RotateCcw, CheckCircle2, XCircle, CalendarClock, MapPin, Trash2, Users, HandCoins, UserCheck, ListChecks } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch, parsePage } from "@/lib/search";
import { formatDateTime } from "@/lib/datetime";
import { signedUrlMap } from "@/lib/storage";
import { formatNumber, formatINR } from "@/lib/utils";
import { PEOPLE_ROLES } from "@/features/common";
import { archiveMeeting, restoreMeeting, setMeetingStatus, addAllActiveAttendees, bulkSetAttendance, setAttendance, removeAttendee } from "@/features/meetings/actions";
import { AddAttendeeForms } from "@/features/meetings/attendee-forms";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Flash } from "@/components/ui/flash";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { toolbarField } from "@/components/ui/toolbar";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;
const TONE = { scheduled: "brand", completed: "green", cancelled: "gray" } as const;
const ATT_STYLE = { invited: "bg-stone-100 text-stone-600", present: "bg-emerald-50 text-emerald-700", absent: "bg-red-50 text-red-700", excused: "bg-amber-50 text-amber-700" } as const;
type SP = { msg?: string; err?: string; q?: string; rs?: string; page?: string };

export default async function MeetingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const profile = await requireRole([...PEOPLE_ROLES]);
  const { id } = await params; const sp = await searchParams; const { t, locale } = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: m } = await supabase.from("meeting_summary").select("*").eq("id", id).maybeSingle();
  if (!m) notFound();
  const archived = !!m.archived_at;

  const q = sanitizeSearch(sp.q).toLowerCase(); const rs = ["invited", "present", "absent", "excused"].includes(sp.rs ?? "") ? sp.rs! : ""; const page = parsePage(sp.page);
  let rq = supabase.from("meeting_roster").select("member_id, member_name, member_code, status, village, city, family_name, photo_path", { count: "exact" }).eq("meeting_id", id);
  if (q) rq = rq.ilike("search_text", `%${q}%`);
  if (rs) rq = rq.eq("status", rs);
  const from = (page - 1) * PAGE_SIZE;
  const { data: roster, count } = await rq.order("first_name").order("member_id").range(from, from + PAGE_SIZE - 1);
  const photos = await signedUrlMap(supabase, (roster ?? []).map((r) => r.photo_path));
  const isAdmin = profile.role === "super_admin";
  const { data: fin } = isAdmin ? await supabase.from("meeting_finance").select("income_total, expense_total, txn_count").eq("meeting_id", id).maybeSingle() : { data: null };
  const income = Number(fin?.income_total ?? 0), expense = Number(fin?.expense_total ?? 0);
  const rate = m.total_count > 0 ? Math.round((m.present_count / m.total_count) * 100) : null;
  const stats: { key: keyof typeof ATT_STYLE; n: number }[] = [{ key: "present", n: m.present_count }, { key: "absent", n: m.absent_count }, { key: "excused", n: m.excused_count }, { key: "invited", n: m.invited_count }];

  return (
    <div className="space-y-5">
      <PageHeader title={m.title} subtitle={m.meeting_code} actions={archived ? (
        <form action={restoreMeeting.bind(null, id)}><Button type="submit" variant="secondary"><RotateCcw className="h-4 w-4" />{t.actions.restore}</Button></form>
      ) : (<>
        {m.status === "scheduled" && <form action={setMeetingStatus.bind(null, id, "completed")}><Button type="submit" variant="secondary"><CheckCircle2 className="h-4 w-4" />{t.meetings.markCompleted}</Button></form>}
        {m.status === "cancelled" && <form action={setMeetingStatus.bind(null, id, "scheduled")}><Button type="submit" variant="secondary"><CalendarClock className="h-4 w-4" />{t.meetings.reopen}</Button></form>}
        {m.status === "scheduled" && <ConfirmButton action={setMeetingStatus.bind(null, id, "cancelled")} label={t.meetings.cancelMeeting} title={t.meetings.cancelMeeting} body={t.meetings.cancelBody} icon={<XCircle className="h-4 w-4" />} />}
        <LinkButton variant="secondary" href={`/meetings/${id}/edit`}><Pencil className="h-4 w-4" />{t.actions.edit}</LinkButton>
        <ConfirmButton action={archiveMeeting.bind(null, id)} label={t.actions.archive} title={t.confirm.archiveTitle} body={t.confirm.archiveBody} icon={<Archive className="h-4 w-4" />} />
      </>)} />
      <Flash t={t} msg={sp.msg} err={sp.err} />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap gap-1.5"><Badge tone={TONE[m.status as keyof typeof TONE]}>{t.meetingStatus[m.status as keyof typeof t.meetingStatus]}</Badge>{archived && <Badge tone="gray">{t.families.archivedBadge}</Badge>}</div>
          <div className="flex gap-2 text-sm"><CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /><div><p className="font-medium">{formatDateTime(m.starts_at, locale)}</p>{m.ends_at && <p className="text-xs text-ink-soft">→ {formatDateTime(m.ends_at, locale)}</p>}</div></div>
          <div className="flex gap-2 text-sm"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /><span>{m.venue || "—"}</span></div>
          {m.description && <p className="whitespace-pre-line text-sm text-ink-soft">{m.description}</p>}
        </Card>
        <Card className="p-5"><h2 className="mb-2 font-semibold">{t.meetings.agenda}</h2><p className="whitespace-pre-line text-sm text-ink-soft">{m.agenda || t.meetings.noAgenda}</p></Card>
        <Card className="p-5"><h2 className="mb-2 font-semibold">{t.meetings.decisions}</h2><p className="whitespace-pre-line text-sm text-ink-soft">{m.decisions || t.meetings.noDecisions}</p></Card>
      </div>

      <section aria-label={t.meetings.attendance} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="p-4"><p className="text-xs text-ink-soft">{t.roster.total}</p><p className="text-2xl font-bold">{formatNumber(m.total_count, locale)}</p></Card>
        {stats.map((s) => <Card key={s.key} className="p-4"><p className="text-xs text-ink-soft">{t.attStatus[s.key]}</p><p className="text-2xl font-bold">{formatNumber(s.n, locale)}</p></Card>)}
        <Card className="p-4"><p className="text-xs text-ink-soft">{t.meetings.attendanceRate}</p><p className="text-2xl font-bold">{rate === null ? "—" : `${formatNumber(rate, locale)}%`}</p></Card>
      </section>

      <Card>
        <CardHeader title={t.meetings.attendance} action={!archived && (
          <div className="flex flex-wrap gap-2">
            <ConfirmButton variant="secondary" action={addAllActiveAttendees.bind(null, id)} label={t.roster.addAll} title={t.roster.addAll} body={t.roster.addAllBody} icon={<Users className="h-4 w-4" />} />
            <ConfirmButton variant="secondary" action={bulkSetAttendance.bind(null, id, "invited", "present")} label={t.roster.markAllPresent} title={t.roster.markAllPresent} body={t.roster.markAllPresentBody} icon={<UserCheck className="h-4 w-4" />} />
            <ConfirmButton variant="ghost" action={bulkSetAttendance.bind(null, id, "invited", "absent")} label={t.roster.markAllAbsent} title={t.roster.markAllAbsent} body={t.roster.markAllAbsentBody} icon={<ListChecks className="h-4 w-4" />} />
          </div>)} />
        {archived ? <p className="border-b border-surface-line p-4 text-sm text-ink-soft">{t.roster.archivedNote}</p> : <AddAttendeeForms meetingId={id} />}

        <form action={`/meetings/${id}`} method="get" className="flex flex-col gap-3 border-b border-surface-line p-4 sm:flex-row">
          <input name="q" defaultValue={q} placeholder={t.roster.searchPlaceholder} aria-label={t.roster.searchPlaceholder} maxLength={60} className={`${toolbarField} min-w-0 flex-1`} />
          <select name="rs" defaultValue={rs} aria-label={t.meetings.status} className={toolbarField}><option value="">{t.table.all}</option>{(["invited", "present", "absent", "excused"] as const).map((s) => <option key={s} value={s}>{t.attStatus[s]}</option>)}</select>
          <button type="submit" className="h-11 rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">{t.table.filter}</button>
          <Link href={`/meetings/${id}`} className="inline-flex h-11 items-center justify-center rounded-lg border border-surface-line bg-white px-4 text-sm font-semibold hover:bg-surface-muted">{t.table.reset}</Link>
        </form>

        {!roster?.length ? <EmptyState icon={<Users className="h-5 w-5" />} title={q || rs ? t.table.noResults : t.roster.empty} /> : (<>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
            <tbody className="divide-y divide-surface-line">
              {roster.map((r) => (
                <tr key={r.member_id} className="hover:bg-surface-muted/60">
                  <td className="px-4 py-2.5"><Link href={`/members/${r.member_id}`} className="flex items-center gap-3 font-medium hover:text-brand-700"><Avatar name={r.member_name ?? ""} src={r.photo_path ? photos.get(r.photo_path) : null} size={36} />
                    <span className="min-w-0"><span className="block truncate">{r.member_name}</span><span className="block text-xs font-normal text-ink-soft">{r.member_code}{r.family_name ? ` · ${r.family_name}` : ""}{r.village || r.city ? ` · ${r.village || r.city}` : ""}</span></span></Link></td>
                  <td className="px-2 py-2.5"><span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", ATT_STYLE[r.status as keyof typeof ATT_STYLE])}>{t.attStatus[r.status as keyof typeof t.attStatus]}</span></td>
                  {!archived && <td className="px-2 py-2.5"><div className="flex justify-end gap-1">
                    {([["present", t.roster.markedPresent, t.roster.setPresent], ["absent", t.roster.markedAbsent, t.roster.setAbsent], ["excused", t.roster.markedExcused, t.roster.setExcused]] as const).map(([st, short, label]) => (
                      <form key={st} action={setAttendance.bind(null, id, r.member_id, st)}>
                        <button type="submit" aria-label={label} title={label} aria-pressed={r.status === st} className={cn("h-9 min-w-9 rounded-lg border px-2 text-xs font-semibold transition-colors", r.status === st ? "border-brand-600 bg-brand-600 text-white" : "border-surface-line bg-white text-ink-soft hover:bg-brand-50")}>{short}</button>
                      </form>))}
                    <ConfirmButton variant="ghost" action={removeAttendee.bind(null, id, r.member_id)} label="" title={t.roster.remove} body={t.confirm.removeBody} icon={<Trash2 className="h-4 w-4 text-red-600" />} />
                  </div></td>}
                </tr>))}
            </tbody></table></div>
          <Pagination t={t} locale={locale} basePath={`/meetings/${id}`} params={{ q, rs }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} />
        </>)}
      </Card>

      <Card><CardHeader title={t.meetings.financeTitle} action={isAdmin && !archived && (
        <div className="flex gap-3 text-sm font-semibold"><Link className="text-brand-700 hover:underline" href={`/income/new?meeting=${id}`}>+ {t.txn.addIncome}</Link><Link className="text-brand-700 hover:underline" href={`/expenses/new?meeting=${id}`}>+ {t.txn.addExpense}</Link></div>)} />
        {!isAdmin ? <EmptyState icon={<HandCoins className="h-5 w-5" />} title={t.meetings.financeRestricted} /> : (
          <div className="grid gap-3 p-5 sm:grid-cols-4">
            <Link href={`/income?meeting=${id}`} className="rounded-lg border border-surface-line p-4 hover:bg-surface-muted/60"><p className="text-xs text-ink-soft">{t.txn.incomeTitle}</p><p className="text-xl font-bold text-emerald-700">{formatINR(income, locale)}</p></Link>
            <Link href={`/expenses?meeting=${id}`} className="rounded-lg border border-surface-line p-4 hover:bg-surface-muted/60"><p className="text-xs text-ink-soft">{t.txn.expenseTitle}</p><p className="text-xl font-bold text-red-700">{formatINR(expense, locale)}</p></Link>
            <div className="rounded-lg border border-surface-line p-4"><p className="text-xs text-ink-soft">{t.meetings.financeNet}</p><p className="text-xl font-bold">{formatINR(Math.round((income - expense) * 100) / 100, locale)}</p></div>
            <div className="rounded-lg border border-surface-line p-4"><p className="text-xs text-ink-soft">{t.meetings.financeEntries}</p><p className="text-xl font-bold">{formatNumber(fin?.txn_count ?? 0, locale)}</p></div>
          </div>)}
      </Card>
    </div>
  );
}
