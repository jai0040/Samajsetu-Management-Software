import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { istToday } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { AccountForm } from "@/features/finance/account-forms";
export default async function EditAccountPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole([...FINANCE_ROLES]); const { t } = await getT(); const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: a } = await supabase.from("accounts").select("id, name, type, bank_name, account_last4, opening_balance, opening_date, notes").eq("id", id).maybeSingle();
  if (!a) notFound();
  return <div className="space-y-5"><PageHeader title={t.accounts.edit} subtitle={a.name} /><AccountForm today={istToday()} account={{ ...a, opening_balance: Number(a.opening_balance) }} /></div>;
}
