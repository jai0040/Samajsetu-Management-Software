import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { istToday } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { loadFormData } from "@/features/finance/txn-list";
import { PageHeader } from "@/components/ui/page-header";
import { TransactionForm } from "@/features/finance/transaction-form";

export default async function NewPage({ searchParams }: { searchParams: Promise<{ meeting?: string }> }) {
  await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  const sp = await searchParams;
  const mid = /^[0-9a-f-]{36}$/i.test(sp.meeting ?? "") ? sp.meeting! : null;
  const { data: mt } = mid ? await (await createClient()).from("meeting_directory").select("id, title, meeting_code").eq("id", mid).maybeSingle() : { data: null };
  const { categories, accounts } = await loadFormData("expense");
  return <div className="space-y-5"><PageHeader title={t.txn.addExpense} /><TransactionForm type="expense" accounts={accounts} categories={categories} today={istToday()} defaultMeeting={mt ? { id: mt.id, label: mt.title, code: mt.meeting_code } : undefined} /></div>;
}
