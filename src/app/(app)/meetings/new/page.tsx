import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { MeetingForm } from "@/features/meetings/meeting-form";

export default async function NewMeetingPage() {
  await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  return <div className="space-y-5"><PageHeader title={t.meetings.add} /><MeetingForm /></div>;
}
