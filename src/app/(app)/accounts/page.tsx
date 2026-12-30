import Link from "next/link";
import { Plus, Landmark, Wallet, ArrowLeftRight, ListChecks } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { formatINR } from "@/lib/utils";
import { formatDay } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Flash } from "@/components/ui/flash";

export const metadata = { title: "Accounts" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; show?: string }> }) {
  await requireRole([...FINANCE_ROLES]);
  const sp = await searchParams; const { t, locale } = await getT(); const supabase = await createClient();
  const archived = sp.show === "archived";
  let q = supabase.from("account_balances").select("*").order("type").order("name");
  q = archived ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  const [{ data: accts }, { data: recent }] = await Promise.all([
    q,
    supabase.from("transaction_list").select("id, txn_code, type, txn_date, amount, account_name, to_account_name, status, notes").in("type", ["transfer", "adjustment"]).order("created_at", { ascending: false }).limit(8),
  ]);
  const totalCents = (accts ?? []).filter((a) => a.is_active).reduce((s, a) => s + Math.round(Number(a.balance) * 100), 0);

  return (
    <div className="space-y-5">
      <PageHeader title={t.accounts.title} actions={<>
        <LinkButton variant="secondary" href="/accounts/cheques"><ListChecks className="h-4 w-4" />{t.accounts.cheques}</LinkButton>
        <LinkButton variant="secondary" href="/accounts/transfer"><ArrowLeftRight className="h-4 w-4" />{t.accounts.transfer}</LinkButton>
        <LinkButton href="/accounts/new"><Plus className="h-4 w-4" />{t.accounts.add}</LinkButton>
      </>} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      {!archived && <Card className="flex items-center gap-4 p-5"><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Wallet className="h-6 w-6" /></div><div><p className="text-sm text-ink-soft">{t.accounts.totalBalance}</p><p className="text-3xl font-bold">{formatINR(totalCents / 100, locale)}</p></div></Card>}
      <div className="flex gap-2 text-sm"><Link href="/accounts" className={`rounded-lg px-3 py-1.5 ${!archived ? "bg-brand-600 text-white" : "bg-white border border-surface-line"}`}>{t.table.activeOnly}</Link><Link href="/accounts?show=archived" className={`rounded-lg px-3 py-1.5 ${archived ? "bg-brand-600 text-white" : "bg-white border border-surface-line"}`}>{t.table.showArchived}</Link></div>

      {!accts?.length ? <Card><EmptyState icon={<Landmark className="h-5 w-5" />} title={t.accounts.empty} /></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {accts.map((a) => (
            <Link key={a.account_id} href={`/accounts/${a.account_id}`} className="group">
              <Card className="h-full p-5 transition group-hover:shadow-md">
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{a.name}</p><p className="text-xs text-ink-soft">{a.account_code} · {a.type === "cash" ? t.accounts.cash : `${a.bank_name ?? t.accounts.bank}${a.account_last4 ? ` ••${a.account_last4}` : ""}`}</p></div>
                  {a.archived_at ? <Badge tone="gray">{t.accounts.archivedBadge}</Badge> : <Badge tone={a.type === "cash" ? "green" : "brand"}>{a.type === "cash" ? t.accounts.cash : t.accounts.bank}</Badge>}</div>
                <p className="mt-4 text-2xl font-bold">{formatINR(Number(a.balance), locale)}</p>
                {(Number(a.pending_in) > 0 || Number(a.pending_out) > 0) && <p className="mt-1 text-xs text-ink-soft">{Number(a.pending_in) > 0 && `${t.accounts.pendingIn}: ${formatINR(Number(a.pending_in), locale)}`}{Number(a.pending_in) > 0 && Number(a.pending_out) > 0 && " · "}{Number(a.pending_out) > 0 && `${t.accounts.pendingOut}: ${formatINR(Number(a.pending_out), locale)}`}</p>}
              </Card></Link>))}
        </div>)}

      {!archived && !!recent?.length && (
        <Card><CardHeader title={t.accounts.recentTransfers} />
          <ul className="divide-y divide-surface-line text-sm">{recent.map((r) => (
            <li key={r.id}><Link href={`/transactions/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted/60">
              <span className="min-w-0"><span className="block truncate font-medium">{r.type === "transfer" ? `${r.account_name} → ${r.to_account_name}` : `${t.txn.types.adjustment}: ${r.account_name}`}</span><span className="block text-xs text-ink-soft">{r.txn_code} · {formatDay(r.txn_date + "T00:00:00+05:30", locale)}{r.status === "cancelled" ? ` · ${t.txn.states.cancelled}` : ""}</span></span>
              <span className={`shrink-0 font-semibold ${r.status === "cancelled" ? "line-through opacity-60" : ""}`}>{formatINR(Number(r.amount), locale)}</span></Link></li>))}</ul></Card>)}
    </div>
  );
}
