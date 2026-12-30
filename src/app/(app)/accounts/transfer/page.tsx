import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { istToday } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { TransferForm } from "@/features/finance/account-forms";
export default async function TransferPage() {
  await requireRole([...FINANCE_ROLES]); const { t } = await getT(); const supabase = await createClient();
  const { data } = await supabase.from("account_balances").select("account_id, name, balance").is("archived_at", null).eq("is_active", true).order("name");
  return <div className="space-y-5"><PageHeader title={t.accounts.transferTitle} /><TransferForm today={istToday()} accounts={(data ?? []).map((a) => ({ id: a.account_id, name: a.name, balance: Number(a.balance) }))} /></div>;
}
