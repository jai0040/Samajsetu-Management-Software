import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { fullName } from "@/lib/people";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { Flash } from "@/components/ui/flash";
import { FamilyForm } from "@/features/families/family-form";

export default async function EditFamilyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  await requireRole([...PEOPLE_ROLES]);
  const { id } = await params; const { err } = await searchParams; const { t } = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: family } = await supabase.from("families").select("id, name, address, village_city, contact_number, notes, head_member_id").eq("id", id).maybeSingle();
  if (!family) notFound();
  const { data: members } = await supabase.from("members").select("id, first_name, middle_name, last_name").eq("family_id", id).is("archived_at", null).order("first_name").limit(200);
  return (
    <div className="space-y-5">
      <PageHeader title={t.families.edit} subtitle={family.name} />
      <Flash t={t} err={err} />
      <FamilyForm family={family} candidates={(members ?? []).map((m) => ({ id: m.id, name: fullName(m) }))} />
    </div>
  );
}
