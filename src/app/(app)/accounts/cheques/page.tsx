import Link from "next/link";
import { CheckCircle2, XCircle, ListChecks } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { formatINR } from "@/lib/utils";
import { formatDay, istToday } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { setChequeStatus } from "@/features/finance/actions";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Flash } from "@/components/ui/flash";
import { Button } from "@/components/ui/button";

export default async function ChequesPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireRole([...FINANCE_ROLES]);
  const sp = await searchParams; const { t, locale } = await getT(); const supabase = await createClient(); const today = istToday();
  const { data } = await supabase.from("transaction_list").select("id, txn_code, type, amount, cheque_number, cheque_date, account_name, payer_name, payee_name, member_display").eq("status", "posted").eq("payment_method", "cheque").eq("cheque_status", "pending").order("cheque_date").limit(300);
  const groups = [{ key: "income", title: t.accounts.pendingIn, rows: (data ?? []).filter((r) => r.type === "income") }, { key: "expense", title: t.accounts.pendingOut, rows: (data ?? []).filter((r) => r.type === "expense") }];
  return (
    <div className="space-y-5">
      <PageHeader title={`${t.accounts.cheques}: ${t.txn.pendingCheques}`} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      <p className="text-xs text-ink-soft">{t.txn.effectiveHint}</p>
      {groups.map((g) => (
        <Card key={g.key}>
          <CardHeader title={`${g.title} (${g.rows.length})`} />
          {!g.rows.length ? <EmptyState icon={<ListChecks className="h-5 w-5" />} title={t.table.noResults} /> : (
            <ul className="divide-y divide-surface-line">{g.rows.map((r) => {
              const due = r.cheque_date < today ? "over" : r.cheque_date === today ? "today" : "future"; return (
              <li key={r.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1"><Link href={`/transactions/${r.id}`} className="font-medium hover:text-brand-700">{(g.key === "income" ? r.member_display ?? r.payer_name : r.payee_name) ?? "—"}</Link>
                  <p className="text-xs text-ink-soft">#{r.cheque_number} · {r.account_name} · {formatDay(r.cheque_date + "T00:00:00+05:30", locale)}</p></div>
                <Badge tone={due === "over" ? "red" : due === "today" ? "brand" : "gray"}>{due === "over" ? t.txn.chequeOverdue : due === "today" ? t.txn.chequeDueToday : t.txn.chequeFuture}</Badge>
                <span className="font-semibold">{formatINR(Number(r.amount), locale)}</span>
                <div className="flex gap-2">
                  <form action={setChequeStatus.bind(null, r.id, "cleared", "/accounts/cheques")}><Button type="submit" aria-label={t.txn.markCleared}><CheckCircle2 className="h-4 w-4" />{t.txn.markCleared}</Button></form>
                  <form action={setChequeStatus.bind(null, r.id, "bounced", "/accounts/cheques")}><Button type="submit" variant="secondary" aria-label={t.txn.markBounced}><XCircle className="h-4 w-4" />{t.txn.markBounced}</Button></form>
                </div></li>); })}</ul>)}
        </Card>))}
    </div>
  );
}
