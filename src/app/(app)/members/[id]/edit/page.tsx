import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { fullName } from "@/lib/people";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { MemberForm } from "@/features/members/member-form";

export default async function EditMemberPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole([...PEOPLE_ROLES]); const { t } = await getT(); const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: m } = await supabase.from("members").select("*").eq("id", id).maybeSingle();
  if (!m) notFound();
  const { data: families } = await supabase.from("families").select("id, name, village_city").is("archived_at", null).order("name").limit(2000);
  return <div className="space-y-5"><PageHeader title={t.members.edit} subtitle={fullName(m)} /><MemberForm member={m} families={families ?? []} /></div>;
}
