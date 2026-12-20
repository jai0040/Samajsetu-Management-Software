import Link from "next/link";
import { GitBranch } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch } from "@/lib/search";
import { fullName, type RelRow } from "@/lib/people";
import { signedUrlMap } from "@/lib/storage";
import { PEOPLE_ROLES } from "@/features/common";
import { buildTree, type TreePerson } from "@/features/tree/build-tree";
import { TreeView } from "@/features/tree/tree-view";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { toolbarField } from "@/components/ui/toolbar";
import { Avatar } from "@/components/ui/avatar";

export const metadata = { title: "Family Tree" };

export default async function FamilyTreePage({ searchParams }: { searchParams: Promise<{ family?: string; q?: string }> }) {
  await requireRole([...PEOPLE_ROLES]);
  const sp = await searchParams; const { t } = await getT();
  const supabase = await createClient();
  const q = sanitizeSearch(sp.q).toLowerCase();
  const familyId = /^[0-9a-f-]{36}$/i.test(sp.family ?? "") ? sp.family! : "";

  const { data: matches } = !familyId && q ? await supabase.from("families").select("id, family_code, name, village_city").is("archived_at", null).ilike("search_text", `%${q}%`).order("name").limit(15) : { data: [] };
  const { data: family } = familyId ? await supabase.from("families").select("id, name").eq("id", familyId).maybeSingle() : { data: null };

  let tree: ReturnType<typeof buildTree> | null = null; let count = 0;
  if (family) {
    const { data: members } = await supabase.from("members").select("id, member_code, first_name, middle_name, last_name, gender, photo_path").eq("family_id", familyId).is("archived_at", null).limit(1000);
    const ids = (members ?? []).map((m) => m.id);
    if (ids.length) {
      const idList = ids.join(",");
      const { data: relsRaw } = await supabase.from("relationships").select("member_id, related_member_id, relation_type").or(`member_id.in.(${idList}),related_member_id.in.(${idList})`).limit(5000);
      const rels = (relsRaw ?? []) as RelRow[];
      // One hop outside the family (e.g. a spouse's parents) so multi-generation links are not lost.
      const extraIds = [...new Set(rels.flatMap((r) => [r.member_id, r.related_member_id]).filter((x) => !ids.includes(x)))].slice(0, 300);
      const { data: extra } = extraIds.length ? await supabase.from("members").select("id, member_code, first_name, middle_name, last_name, gender, photo_path").in("id", extraIds).is("archived_at", null) : { data: [] };
      const photos = await signedUrlMap(supabase, [...(members ?? []), ...(extra ?? [])].map((m) => m.photo_path));
      const toP = (external: boolean) => (m: NonNullable<typeof members>[number]): TreePerson => ({ id: m.id, name: fullName(m), gender: m.gender as TreePerson["gender"], code: m.member_code, external, photo: m.photo_path ? photos.get(m.photo_path) : null });
      const people = [...(members ?? []).map(toP(false)), ...(extra ?? []).map(toP(true))];
      count = people.length; tree = buildTree(people, rels);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={family ? `${t.tree.title}: ${family.name}` : t.tree.title} />
      <Card className="p-4">
        <form action="/family-tree" method="get" className="flex gap-3">
          <input name="q" defaultValue={q} placeholder={t.families.searchPlaceholder} aria-label={t.tree.selectFamily} maxLength={60} className={`${toolbarField} min-w-0 flex-1`} />
          <button type="submit" className="h-11 rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">{t.table.filter}</button>
        </form>
        {matches && matches.length > 0 && (
          <ul className="mt-3 divide-y divide-surface-line rounded-lg border border-surface-line">
            {matches.map((f) => (<li key={f.id}><Link href={`/family-tree?family=${f.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-brand-50"><Avatar name={f.name} size={32} /><span className="font-medium">{f.name}</span><span className="text-xs text-ink-soft">{f.family_code}{f.village_city ? ` · ${f.village_city}` : ""}</span></Link></li>))}
          </ul>)}
        {q && !familyId && matches?.length === 0 && <p className="mt-3 text-sm text-ink-soft">{t.table.noResults}</p>}
      </Card>

      {!family ? <Card><EmptyState icon={<GitBranch className="h-5 w-5" />} title={t.tree.chooseHint} /></Card>
      : !tree || count === 0 ? <Card><EmptyState icon={<GitBranch className="h-5 w-5" />} title={t.tree.empty} /></Card>
      : (<>
        {tree.roots.length > 0 ? <Card className="p-5"><TreeView roots={tree.roots} externalLabel={t.tree.external} /></Card>
          : <Card><EmptyState icon={<GitBranch className="h-5 w-5" />} title={t.relations.none} hint={t.relations.sameFamilyNote} /></Card>}
        {tree.unlinked.length > 0 && (
          <Card className="p-5"><h2 className="mb-3 text-sm font-semibold">{t.tree.unlinked}</h2>
            <div className="flex flex-wrap gap-2">{tree.unlinked.map((p) => <Link key={p.id} href={`/members/${p.id}`} className="rounded-full border border-surface-line bg-white px-3 py-1.5 text-sm hover:bg-brand-50">{p.name}</Link>)}</div></Card>)}
      </>)}
    </div>
  );
}
