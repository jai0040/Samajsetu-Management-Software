import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, GitBranch, Plus, Archive, RotateCcw, Phone, MapPin, Crown } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { fullName } from "@/lib/people";
import { signedUrlMap } from "@/lib/storage";
import { formatNumber } from "@/lib/utils";
import { PEOPLE_ROLES } from "@/features/common";
import { archiveFamily, restoreFamily } from "@/features/families/actions";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Flash } from "@/components/ui/flash";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Button } from "@/components/ui/button";

export default async function FamilyProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireRole([...PEOPLE_ROLES]);
  const { id } = await params; const sp = await searchParams; const { t, locale } = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: f } = await supabase.from("family_summary").select("*").eq("id", id).maybeSingle();
  if (!f) notFound();
  const { data: members } = await supabase.from("members").select("id, member_code, first_name, middle_name, last_name, gender, mobile, status, photo_path")
    .eq("family_id", id).is("archived_at", null).order("first_name").limit(500);
  const photos = await signedUrlMap(supabase, [f.photo_path, ...(members ?? []).map((m) => m.photo_path)]);

  return (
    <div className="space-y-5">
      <PageHeader title={f.name} subtitle={f.family_code} actions={f.archived_at ? (
        <form action={restoreFamily.bind(null, id)}><Button type="submit" variant="secondary"><RotateCcw className="h-4 w-4" />{t.actions.restore}</Button></form>
      ) : (<>
        <LinkButton variant="secondary" href={`/family-tree?family=${id}`}><GitBranch className="h-4 w-4" />{t.families.viewTree}</LinkButton>
        <LinkButton variant="secondary" href={`/families/${id}/edit`}><Pencil className="h-4 w-4" />{t.actions.edit}</LinkButton>
        <ConfirmButton action={archiveFamily.bind(null, id)} label={t.actions.archive} title={t.confirm.archiveTitle} body={t.confirm.archiveBody} icon={<Archive className="h-4 w-4" />} />
      </>)} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={f.name} src={f.photo_path ? photos.get(f.photo_path) : null} size={64} />
            <div className="min-w-0"><p className="truncate text-lg font-semibold">{f.name}</p>{f.archived_at && <Badge tone="gray">{t.families.archivedBadge}</Badge>}</div>
          </div>
          <dl className="space-y-3 text-sm">
            <div className="flex gap-2"><Crown className="mt-0.5 h-4 w-4 text-brand-600" /><div><dt className="text-xs text-ink-soft">{t.families.head}</dt><dd className="font-medium">{f.head_name ?? t.families.noHead}</dd></div></div>
            <div className="flex gap-2"><Phone className="mt-0.5 h-4 w-4 text-brand-600" /><div><dt className="text-xs text-ink-soft">{t.families.contact}</dt><dd>{f.contact_number ?? "—"}</dd></div></div>
            <div className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 text-brand-600" /><div><dt className="text-xs text-ink-soft">{t.families.village}</dt><dd>{f.village_city ?? "—"}</dd><dd className="mt-1 whitespace-pre-line text-ink-soft">{f.address}</dd></div></div>
            <div><dt className="text-xs text-ink-soft">{t.families.memberCount}</dt><dd className="text-xl font-bold">{formatNumber(f.member_count ?? 0, locale)}</dd></div>
            {f.notes && <div><dt className="text-xs text-ink-soft">{t.families.notes}</dt><dd className="whitespace-pre-line">{f.notes}</dd></div>}
          </dl>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title={t.families.members} action={!f.archived_at && <Link href={`/members/new?family=${id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"><Plus className="h-4 w-4" />{t.families.addMember}</Link>} />
          {!members?.length ? <EmptyState icon={<Plus className="h-5 w-5" />} title={t.families.noMembers} /> : (
            <ul className="divide-y divide-surface-line">
              {members.map((m) => { const n = fullName(m); return (
                <li key={m.id}><Link href={`/members/${m.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-muted/60">
                  <Avatar name={n} src={m.photo_path ? photos.get(m.photo_path) : null} />
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{n}{m.id === f.head_member_id && <Crown className="ml-1.5 inline h-3.5 w-3.5 text-brand-600" />}</p><p className="text-xs text-ink-soft">{m.member_code} · {t.gender[m.gender as keyof typeof t.gender]}{m.mobile ? ` · ${m.mobile}` : ""}</p></div>
                  <Badge tone={m.status === "active" ? "green" : "gray"}>{t.status[m.status as keyof typeof t.status]}</Badge>
                </Link></li>); })}
            </ul>)}
        </Card>
      </div>
    </div>
  );
}
