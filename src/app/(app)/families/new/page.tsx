import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { PEOPLE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { FamilyForm } from "@/features/families/family-form";

export default async function NewFamilyPage() {
  await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  return <div className="space-y-5"><PageHeader title={t.families.add} /><FamilyForm /></div>;
}
