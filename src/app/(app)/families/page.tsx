import Link from "next/link";
import { Plus, Home } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch, parsePage, pickSort } from "@/lib/search";
import { signedUrlMap } from "@/lib/storage";
import { formatNumber } from "@/lib/utils";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Toolbar, toolbarField } from "@/components/ui/toolbar";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Pagination } from "@/components/ui/pagination";
import { Flash } from "@/components/ui/flash";

export const metadata = { title: "Families" };
const PAGE_SIZE = 20;
const SORTS = ["name", "village_city", "member_count", "created_at"] as const;
type SP = { q?: string; village?: string; show?: string; sort?: string; dir?: string; page?: string; msg?: string; err?: string };

export default async function FamiliesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole([...PEOPLE_ROLES]);
  const sp = await searchParams; const { t, locale } = await getT();
  const supabase = await createClient();
  const q = sanitizeSearch(sp.q).toLowerCase(); const village = sanitizeSearch(sp.village, 40).toLowerCase();
  const sort = pickSort(sp.sort, SORTS, "name"); const dir = sp.dir === "desc" ? "desc" : "asc"; const page = parsePage(sp.page);
  const archived = sp.show === "archived";

  let query = supabase.from("family_summary").select("id, family_code, name, village_city, contact_number, photo_path, archived_at, member_count, head_name", { count: "exact" });
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (q) query = query.ilike("search_text", `%${q}%`);
  if (village) query = query.ilike("village_city", `%${village}%`);
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await query.order(sort, { ascending: dir === "asc" }).order("id").range(from, from + PAGE_SIZE - 1);
  const rows = data ?? []; const total = count ?? 0;
  const photos = await signedUrlMap(supabase, rows.map((r) => r.photo_path));

  return (
    <div className="space-y-5">
      <PageHeader title={t.families.title} actions={<LinkButton href="/families/new"><Plus className="h-4 w-4" />{t.families.add}</LinkButton>} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      <Toolbar t={t} action="/families" q={q} placeholder={t.families.searchPlaceholder} sort={sort} dir={dir}
        sortOptions={[{ value: "name", label: t.families.name }, { value: "village_city", label: t.families.village }, { value: "member_count", label: t.families.memberCount }, { value: "created_at", label: t.members.joined }]}>
        <input name="village" defaultValue={village} placeholder={t.families.village} aria-label={t.families.village} maxLength={40} className={`${toolbarField} w-full lg:w-36`} />
        <select name="show" defaultValue={sp.show ?? ""} aria-label={t.table.showArchived} className={toolbarField}><option value="">{t.table.activeOnly}</option><option value="archived">{t.table.showArchived}</option></select>
      </Toolbar>
      <Card className="overflow-hidden">
        {error ? <p role="alert" className="p-6 text-sm text-red-600">{t.common.errorGeneric}</p>
        : rows.length === 0 ? <EmptyState icon={<Home className="h-5 w-5" />} title={q || village ? t.table.noResults : t.families.empty} />
        : (<>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-ink-soft"><tr>
              <th className="px-4 py-3">{t.families.name}</th><th className="px-4 py-3">{t.families.code}</th><th className="hidden px-4 py-3 md:table-cell">{t.families.head}</th>
              <th className="hidden px-4 py-3 sm:table-cell">{t.families.village}</th><th className="px-4 py-3 text-right">{t.families.memberCount}</th></tr></thead>
            <tbody className="divide-y divide-surface-line">
              {rows.map((f) => (
                <tr key={f.id} className="hover:bg-surface-muted/60">
                  <td className="px-4 py-3"><Link href={`/families/${f.id}`} className="flex items-center gap-3 font-medium hover:text-brand-700"><Avatar name={f.name} src={f.photo_path ? photos.get(f.photo_path) : null} />{f.name}{f.archived_at && <Badge tone="gray">{t.families.archivedBadge}</Badge>}</Link></td>
                  <td className="px-4 py-3 text-ink-soft">{f.family_code}</td>
                  <td className="hidden px-4 py-3 md:table-cell">{f.head_name ?? "—"}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">{f.village_city ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatNumber(f.member_count ?? 0, locale)}</td>
                </tr>))}
            </tbody></table></div>
          <Pagination t={t} locale={locale} basePath="/families" params={{ q, village, show: sp.show, sort, dir }} page={page} pageSize={PAGE_SIZE} total={total} />
        </>)}
      </Card>
    </div>
  );
}
