import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { istToday } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { AccountForm } from "@/features/finance/account-forms";
export default async function NewAccountPage() {
  await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  return <div className="space-y-5"><PageHeader title={t.accounts.add} /><AccountForm today={istToday()} /></div>;
}
