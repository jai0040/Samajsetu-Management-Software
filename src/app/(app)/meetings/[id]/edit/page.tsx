import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { isoToIstInput } from "@/lib/datetime";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { MeetingForm } from "@/features/meetings/meeting-form";

export default async function EditMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole([...PEOPLE_ROLES]); const { t } = await getT(); const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: m } = await supabase.from("meetings").select("*").eq("id", id).maybeSingle();
  if (!m) notFound();
  return (
    <div className="space-y-5"><PageHeader title={t.meetings.edit} subtitle={m.title} />
      <MeetingForm meeting={{ id: m.id, title: m.title, starts_at: isoToIstInput(m.starts_at), ends_at: isoToIstInput(m.ends_at), venue: m.venue, description: m.description, agenda: m.agenda, decisions: m.decisions, status: m.status }} />
    </div>
  );
}
