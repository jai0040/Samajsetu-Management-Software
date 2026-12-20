import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch, parsePage, pickSort } from "@/lib/search";
import { fullName } from "@/lib/people";
import { signedUrlMap } from "@/lib/storage";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Toolbar, toolbarField } from "@/components/ui/toolbar";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Pagination } from "@/components/ui/pagination";
import { Flash } from "@/components/ui/flash";

export const metadata = { title: "Members" };
const PAGE_SIZE = 20;
const SORTS = ["first_name", "member_code", "created_at"] as const;
type SP = { q?: string; status?: string; gender?: string; village?: string; family?: string; show?: string; sort?: string; dir?: string; page?: string; msg?: string; err?: string };

export default async function MembersPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole([...PEOPLE_ROLES]);
  const sp = await searchParams; const { t, locale } = await getT();
  const supabase = await createClient();
  const q = sanitizeSearch(sp.q).toLowerCase(); const village = sanitizeSearch(sp.village, 40).toLowerCase();
  const sort = pickSort(sp.sort, SORTS, "first_name"); const dir = sp.dir === "desc" ? "desc" : "asc";
  const page = parsePage(sp.page); const archived = sp.show === "archived";
  const status = ["active", "inactive", "deceased", "migrated"].includes(sp.status ?? "") ? sp.status! : "";
  const gender = ["male", "female", "other"].includes(sp.gender ?? "") ? sp.gender! : "";
  const familyId = /^[0-9a-f-]{36}$/i.test(sp.family ?? "") ? sp.family! : "";

  let query = supabase.from("members").select("id, member_code, first_name, middle_name, last_name, gender, mobile, village, city, status, photo_path, archived_at, family:families(id, name)", { count: "exact" });
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (q) {
    // Match the member's own fields OR the name of their family.
    const { data: fam } = await supabase.from("families").select("id").ilike("search_text", `%${q}%`).limit(200);
    const ids = (fam ?? []).map((f) => f.id);
    query = ids.length ? query.or(`search_text.ilike.%${q}%,family_id.in.(${ids.join(",")})`) : query.ilike("search_text", `%${q}%`);
  }
  if (village) query = query.ilike("village", `%${village}%`);
  if (status) query = query.eq("status", status);
  if (gender) query = query.eq("gender", gender);
  if (familyId) query = query.eq("family_id", familyId);
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await query.order(sort, { ascending: dir === "asc" }).order("id").range(from, from + PAGE_SIZE - 1);
  const rows = data ?? []; const total = count ?? 0;
  const photos = await signedUrlMap(supabase, rows.map((r) => r.photo_path));
  const familyName = familyId ? (await supabase.from("families").select("name").eq("id", familyId).maybeSingle()).data?.name : null;
  const params = { q, status, gender, village, family: familyId, show: sp.show, sort, dir };

  return (
    <div className="space-y-5">
      <PageHeader title={t.members.title} actions={<LinkButton href={`/members/new${familyId ? `?family=${familyId}` : ""}`}><Plus className="h-4 w-4" />{t.members.add}</LinkButton>} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      <Toolbar t={t} action="/members" q={q} placeholder={t.members.searchPlaceholder} hidden={{ family: familyId }} sort={sort} dir={dir}
        sortOptions={[{ value: "first_name", label: t.members.fullName }, { value: "member_code", label: t.members.code }, { value: "created_at", label: t.members.joined }]}>
        <input name="village" defaultValue={village} placeholder={t.members.village} aria-label={t.members.village} maxLength={40} className={`${toolbarField} w-full lg:w-32`} />
        <select name="status" defaultValue={status} aria-label={t.members.status} className={toolbarField}><option value="">{t.table.all}</option>{(["active", "inactive", "deceased", "migrated"] as const).map((s) => <option key={s} value={s}>{t.status[s]}</option>)}</select>
        <select name="gender" defaultValue={gender} aria-label={t.members.gender} className={toolbarField}><option value="">{t.table.all}</option>{(["male", "female", "other"] as const).map((g) => <option key={g} value={g}>{t.gender[g]}</option>)}</select>
        <select name="show" defaultValue={sp.show ?? ""} aria-label={t.table.showArchived} className={toolbarField}><option value="">{t.table.activeOnly}</option><option value="archived">{t.table.showArchived}</option></select>
      </Toolbar>
      {familyName && <p className="text-sm text-ink-soft">{t.members.family}: <b>{familyName}</b> · <Link className="text-brand-700 underline" href="/members">{t.table.reset}</Link></p>}

      <Card className="overflow-hidden">
        {error ? <p role="alert" className="p-6 text-sm text-red-600">{t.common.errorGeneric}</p>
        : rows.length === 0 ? <EmptyState icon={<Users className="h-5 w-5" />} title={q || village || status || gender || familyId ? t.table.noResults : t.members.empty} />
        : (<>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-ink-soft"><tr>
                <th className="px-4 py-3">{t.members.fullName}</th><th className="px-4 py-3">{t.members.code}</th><th className="hidden px-4 py-3 md:table-cell">{t.members.family}</th>
                <th className="hidden px-4 py-3 sm:table-cell">{t.members.mobile}</th><th className="hidden px-4 py-3 lg:table-cell">{t.members.village}</th><th className="px-4 py-3">{t.members.status}</th></tr></thead>
              <tbody className="divide-y divide-surface-line">
                {rows.map((m) => { const fam = m.family as unknown as { id: string; name: string } | null; const name = fullName(m); return (
                  <tr key={m.id} className="hover:bg-surface-muted/60">
                    <td className="px-4 py-3"><Link href={`/members/${m.id}`} className="flex items-center gap-3 font-medium hover:text-brand-700"><Avatar name={name} src={m.photo_path ? photos.get(m.photo_path) : null} />{name}</Link></td>
                    <td className="px-4 py-3 text-ink-soft">{m.member_code}</td>
                    <td className="hidden px-4 py-3 md:table-cell">{fam ? <Link href={`/families/${fam.id}`} className="hover:text-brand-700">{fam.name}</Link> : "—"}</td>
                    <td className="hidden px-4 py-3 sm:table-cell">{m.mobile ?? "—"}</td>
                    <td className="hidden px-4 py-3 lg:table-cell">{m.village || m.city || "—"}</td>
                    <td className="px-4 py-3"><Badge tone={m.archived_at ? "gray" : m.status === "active" ? "green" : m.status === "deceased" ? "gray" : "brand"}>{m.archived_at ? t.families.archivedBadge : t.status[m.status as keyof typeof t.status]}</Badge></td>
                  </tr>); })}
              </tbody>
            </table>
          </div>
          <Pagination t={t} locale={locale} basePath="/members" params={params} page={page} pageSize={PAGE_SIZE} total={total} />
        </>)}
      </Card>
    </div>
  );
}
