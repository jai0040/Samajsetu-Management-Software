import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { MemberForm } from "@/features/members/member-form";

export default async function NewMemberPage({ searchParams }: { searchParams: Promise<{ family?: string }> }) {
  await requireRole([...PEOPLE_ROLES]); const { t } = await getT(); const sp = await searchParams;
  const supabase = await createClient();
  const { data: families } = await supabase.from("families").select("id, name, village_city").is("archived_at", null).order("name").limit(2000);
  const fam = /^[0-9a-f-]{36}$/i.test(sp.family ?? "") ? sp.family : undefined;
  return <div className="space-y-5"><PageHeader title={t.members.add} /><MemberForm families={families ?? []} defaultFamilyId={fam} /></div>;
}
