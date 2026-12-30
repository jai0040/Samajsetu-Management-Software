import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { formatINR } from "@/lib/utils";
import { formatDay, istToday } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Flash } from "@/components/ui/flash";
import { ReconcileForm } from "@/features/finance/account-forms";
import { Scale } from "lucide-react";

export default async function ReconcilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const profile = await requireRole([...FINANCE_ROLES]);
  const { id } = await params; const sp = await searchParams; const { t, locale } = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: a }, { data: hist }] = await Promise.all([
    supabase.from("account_balances").select("name, balance").eq("account_id", id).maybeSingle(),
    supabase.from("reconciliations").select("id, as_of_date, statement_balance, system_balance, difference, adjustment_txn_id, notes").eq("account_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  if (!a) notFound();
  return (
    <div className="space-y-5">
      <PageHeader title={t.accounts.reconcileTitle} subtitle={a.name} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      <Card className="space-y-4 p-5">
        <p className="text-sm">{t.accounts.systemBalance}: <b>{formatINR(Number(a.balance), locale)}</b></p>
        <ReconcileForm accountId={id} today={istToday()} canAdjust={profile.role === "super_admin"} />
      </Card>
      <Card><CardHeader title={t.accounts.history} />
        {!hist?.length ? <EmptyState icon={<Scale className="h-5 w-5" />} title={t.accounts.noEntries} /> : (
          <ul className="divide-y divide-surface-line text-sm">{hist.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"><span>{formatDay(h.as_of_date + "T00:00:00+05:30", locale)}</span>
              <span className="text-ink-soft">{formatINR(Number(h.statement_balance), locale)} vs {formatINR(Number(h.system_balance), locale)}</span>
              <Badge tone={Number(h.difference) === 0 ? "green" : "brand"}>{Number(h.difference) === 0 ? t.accounts.matched : `${t.accounts.difference}: ${formatINR(Number(h.difference), locale)}`}</Badge></li>))}</ul>)}
      </Card>
    </div>
  );
}
