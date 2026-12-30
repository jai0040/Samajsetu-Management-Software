import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Archive, RotateCcw, Trash2, FileText, Users2, CalendarDays, HandCoins, History } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { fullName, calcAge, formatDate, describeRelation, type Gender, type RelationType } from "@/lib/people";
import { signedUrl, signedUrlMap } from "@/lib/storage";
import { formatDateTime, formatDay } from "@/lib/datetime";
import { formatINR } from "@/lib/utils";
import { PEOPLE_ROLES } from "@/features/common";
import { archiveMember, restoreMember, removeRelationship, deleteDocument } from "@/features/members/actions";
import { RelationshipForm } from "@/features/members/relationship-form";
import { DocumentForm } from "@/features/members/document-form";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Flash } from "@/components/ui/flash";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Button } from "@/components/ui/button";

type Rel = { id: string; member_id: string; related_member_id: string; relation_type: RelationType };
const Row = ({ label, value }: { label: string; value?: string | null }) => (
  <div><dt className="text-xs text-ink-soft">{label}</dt><dd className="whitespace-pre-line text-sm">{value || "—"}</dd></div>
);

export default async function MemberProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const profile = await requireRole([...PEOPLE_ROLES]);
  const { id } = await params; const sp = await searchParams; const { t, locale } = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: m } = await supabase.from("members").select("*, family:families(id, name)").eq("id", id).maybeSingle();
  if (!m) notFound();
  const fam = m.family as unknown as { id: string; name: string } | null;
  const name = fullName(m);

  const [{ data: relsRaw }, { data: docs }, { data: history }, { data: meetingHistory }] = await Promise.all([
    supabase.from("relationships").select("id, member_id, related_member_id, relation_type").or(`member_id.eq.${id},related_member_id.eq.${id}`),
    supabase.from("documents").select("id, title, file_name, storage_path, size_bytes, created_at").eq("member_id", id).order("created_at", { ascending: false }),
    supabase.from("member_family_history").select("id, joined_at, left_at, family:families(id, name)").eq("member_id", id).order("joined_at", { ascending: false }),
    supabase.from("member_meeting_history").select("meeting_id, title, meeting_code, starts_at, status, meeting_status").eq("member_id", id).order("starts_at", { ascending: false }).limit(50),
  ]);
  const rels = (relsRaw ?? []) as Rel[];
  const otherIds = [...new Set(rels.map((r) => (r.member_id === id ? r.related_member_id : r.member_id)))];
  const { data: others } = otherIds.length ? await supabase.from("members").select("id, member_code, first_name, middle_name, last_name, gender").in("id", otherIds) : { data: [] };
  const otherMap = new Map((others ?? []).map((o) => [o.id, o]));
  const spouseRel = rels.find((r) => r.relation_type === "spouse");
  const spouseM = spouseRel ? otherMap.get(spouseRel.member_id === id ? spouseRel.related_member_id : spouseRel.member_id) : null;
  const [photoUrl, docUrls] = await Promise.all([signedUrl(supabase, m.photo_path), signedUrlMap(supabase, (docs ?? []).map((d) => d.storage_path))]);
  const isAdmin = profile.role === "super_admin";
  const { data: gifts } = isAdmin ? await supabase.from("transaction_list").select("id, txn_date, amount, category_name, category_name_gu, status, is_effective, meeting_title").eq("type", "income").eq("member_id", id).order("txn_date", { ascending: false }).limit(20) : { data: null };
  const age = calcAge(m.date_of_birth);
  const s = t.members;

  return (
    <div className="space-y-5">
      <PageHeader title={name} subtitle={m.member_code} actions={m.archived_at ? (
        <form action={restoreMember.bind(null, id)}><Button type="submit" variant="secondary"><RotateCcw className="h-4 w-4" />{t.actions.restore}</Button></form>
      ) : (<>
        <LinkButton variant="secondary" href={`/members/${id}/edit`}><Pencil className="h-4 w-4" />{t.actions.edit}</LinkButton>
        <ConfirmButton action={archiveMember.bind(null, id)} label={t.actions.archive} title={t.confirm.archiveTitle} body={t.confirm.archiveBody} icon={<Archive className="h-4 w-4" />} />
      </>)} />
      <Flash t={t} msg={sp.msg} err={sp.err} />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-4"><Avatar name={name} src={photoUrl} size={72} />
            <div className="min-w-0"><p className="truncate text-lg font-semibold">{name}</p>
              <div className="mt-1 flex flex-wrap gap-1.5"><Badge tone={m.status === "active" ? "green" : "gray"}>{t.status[m.status as keyof typeof t.status]}</Badge>{m.archived_at && <Badge tone="gray">{t.families.archivedBadge}</Badge>}</div></div></div>
          <dl className="grid grid-cols-2 gap-4">
            <Row label={s.gender} value={t.gender[m.gender as keyof typeof t.gender]} />
            <Row label={s.dob} value={m.date_of_birth ? `${formatDate(m.date_of_birth, locale)}${age !== null ? ` (${age})` : ""}` : null} />
            <Row label={s.mobile} value={m.mobile} /><Row label={s.email} value={m.email} />
            <Row label={s.bloodGroup} value={m.blood_group} />
            <div><dt className="text-xs text-ink-soft">{s.family}</dt><dd className="text-sm">{fam ? <Link className="text-brand-700 hover:underline" href={`/families/${fam.id}`}>{fam.name}</Link> : "—"}</dd></div>
            <Row label={s.father} value={m.father_name} /><Row label={s.mother} value={m.mother_name} />
            <div className="col-span-2"><dt className="text-xs text-ink-soft">{s.spouse}</dt><dd className="text-sm">{spouseM ? <Link className="text-brand-700 hover:underline" href={`/members/${spouseM.id}`}>{fullName(spouseM)}</Link> : "—"}</dd></div>
          </dl>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Row label={s.education} value={m.education} /><Row label={s.occupation} value={m.occupation} />
            <div className="sm:col-span-2"><Row label={s.business} value={m.business_details} /></div>
            <Row label={s.currentAddress} value={m.current_address} /><Row label={s.permanentAddress} value={m.permanent_address} />
            <Row label={s.village} value={m.village} /><Row label={`${s.city} / ${s.postalCode}`} value={[m.city, m.postal_code].filter(Boolean).join(" · ")} />
            <div className="sm:col-span-2"><Row label={s.notes} value={m.notes} /></div>
          </dl>
        </Card>
      </div>

      <Card>
        <CardHeader title={t.relations.title} />
        {rels.length === 0 ? <EmptyState icon={<Users2 className="h-5 w-5" />} title={t.relations.none} /> : (
          <ul className="divide-y divide-surface-line">
            {rels.map((r) => { const oid = r.member_id === id ? r.related_member_id : r.member_id; const o = otherMap.get(oid); if (!o) return null;
              const d = describeRelation(r, id, o.gender as Gender); return (
              <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                <Badge>{t.relation[d.label]}</Badge>
                <Link href={`/members/${o.id}`} className="min-w-0 flex-1 truncate font-medium hover:text-brand-700">{fullName(o)} <span className="text-xs text-ink-soft">{o.member_code}</span></Link>
                {!m.archived_at && <ConfirmButton variant="ghost" action={removeRelationship.bind(null, id, r.id)} label="" title={t.confirm.removeTitle} body={t.confirm.removeBody} icon={<Trash2 className="h-4 w-4 text-red-600" />} />}
              </li>); })}
          </ul>)}
        {!m.archived_at && <RelationshipForm memberId={id} />}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t.documents.title} />
          {!docs?.length ? <EmptyState icon={<FileText className="h-5 w-5" />} title={t.documents.none} /> : (
            <ul className="divide-y divide-surface-line">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-5 py-3">
                  <FileText className="h-5 w-5 shrink-0 text-brand-600" />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{d.title}</p><p className="truncate text-xs text-ink-soft">{d.file_name} · {(d.size_bytes / 1024).toFixed(0)} KB · {formatDate(d.created_at, locale)}</p></div>
                  {docUrls.get(d.storage_path) && <a href={docUrls.get(d.storage_path)} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-brand-700 hover:underline">{t.documents.download}</a>}
                  <ConfirmButton variant="ghost" action={deleteDocument.bind(null, id, d.id)} label="" title={t.confirm.removeTitle} body={t.confirm.removeBody} icon={<Trash2 className="h-4 w-4 text-red-600" />} />
                </li>))}
            </ul>)}
          <DocumentForm memberId={id} />
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title={s.familyHistory} />
            {!history?.length ? <EmptyState icon={<History className="h-5 w-5" />} title={s.noHistory} /> : (
              <ul className="divide-y divide-surface-line text-sm">
                {history.map((h) => { const hf = h.family as unknown as { id: string; name: string } | null; return (
                  <li key={h.id} className="flex items-center justify-between gap-3 px-5 py-3"><span className="font-medium">{hf?.name ?? "—"}</span>
                    <span className="text-xs text-ink-soft">{formatDate(h.joined_at, locale)} → {h.left_at ? formatDate(h.left_at, locale) : s.current}</span></li>); })}
              </ul>)}
          </Card>
          <Card>
            <CardHeader title={s.meetingHistory} />
            {!meetingHistory?.length ? <EmptyState icon={<CalendarDays className="h-5 w-5" />} title={t.table.noResults} /> : (
              <ul className="divide-y divide-surface-line text-sm">
                {meetingHistory.map((h) => (
                  <li key={h.meeting_id}><Link href={`/meetings/${h.meeting_id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted/60">
                    <span className="min-w-0"><span className="block truncate font-medium">{h.title}</span><span className="block text-xs text-ink-soft">{formatDateTime(h.starts_at, locale)}</span></span>
                    <Badge tone={h.status === "present" ? "green" : h.status === "absent" ? "red" : h.status === "excused" ? "brand" : "gray"}>{t.attStatus[h.status as keyof typeof t.attStatus]}</Badge>
                  </Link></li>))}
              </ul>)}
          </Card>
          <Card><CardHeader title={s.contributions} />
            {!isAdmin ? <EmptyState icon={<HandCoins className="h-5 w-5" />} title={s.contributionsRestricted} />
            : !gifts?.length ? <EmptyState icon={<HandCoins className="h-5 w-5" />} title={t.table.noResults} /> : (
              <ul className="divide-y divide-surface-line text-sm">{gifts.map((g) => (
                <li key={g.id}><Link href={`/transactions/${g.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted/60">
                  <span className="min-w-0"><span className="block truncate font-medium">{locale === "gu" && g.category_name_gu ? g.category_name_gu : g.category_name}{g.meeting_title ? ` · ${g.meeting_title}` : ""}</span><span className="block text-xs text-ink-soft">{formatDay(g.txn_date + "T00:00:00+05:30", locale)}{g.status === "cancelled" ? ` · ${t.txn.states.cancelled}` : !g.is_effective ? ` · ${t.txn.notCounted}` : ""}</span></span>
                  <span className={`shrink-0 font-semibold ${g.status === "cancelled" ? "line-through opacity-60" : ""}`}>{formatINR(Number(g.amount), locale)}</span></Link></li>))}</ul>)}
          </Card>
        </div>
      </div>
    </div>
  );
}
