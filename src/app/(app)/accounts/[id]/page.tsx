import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Archive, RotateCcw, Scale, Landmark } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { parsePage } from "@/lib/search";
import { formatINR } from "@/lib/utils";
import { formatDay } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { archiveAccount, restoreAccount } from "@/features/finance/actions";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Flash } from "@/components/ui/flash";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";

const PAGE_SIZE = 30;
export default async function AccountPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string; page?: string }> }) {
  await requireRole([...FINANCE_ROLES]);
  const { id } = await params; const sp = await searchParams; const { t, locale } = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient(); const page = parsePage(sp.page);
  const { data: a } = await supabase.from("account_balances").select("*").eq("account_id", id).maybeSingle();
  if (!a) notFound();
  const off = (page - 1) * PAGE_SIZE;
  const { data: rows, count } = await supabase.from("account_statement").select("txn_id, txn_date, delta, running_balance, txn_code, type, payment_method, receipt_no, notes, payer_name, payee_name, category_name, category_name_gu", { count: "exact" })
    .eq("account_id", id).order("txn_date", { ascending: false }).order("created_at", { ascending: false }).order("txn_id").range(off, off + PAGE_SIZE - 1);
  const archived = !!a.archived_at;

  return (
    <div className="space-y-5">
      <PageHeader title={a.name} subtitle={`${a.account_code} · ${a.type === "cash" ? t.accounts.cash : `${a.bank_name ?? ""}${a.account_last4 ? ` ••${a.account_last4}` : ""}`}`} actions={archived ? (
        <form action={restoreAccount.bind(null, id)}><Button type="submit" variant="secondary"><RotateCcw className="h-4 w-4" />{t.actions.restore}</Button></form>
      ) : (<>
        <LinkButton variant="secondary" href={`/accounts/${id}/reconcile`}><Scale className="h-4 w-4" />{t.accounts.reconcile}</LinkButton>
        <LinkButton variant="secondary" href={`/accounts/${id}/edit`}><Pencil className="h-4 w-4" />{t.actions.edit}</LinkButton>
        <ConfirmButton action={archiveAccount.bind(null, id)} label={t.actions.archive} title={t.confirm.archiveTitle} body={`${t.confirm.archiveBody} ${t.accounts.archiveBlocked}`} icon={<Archive className="h-4 w-4" />} />
      </>)} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      <section className="grid gap-3 sm:grid-cols-4">
        <Card className="p-4 sm:col-span-2"><p className="text-xs text-ink-soft">{t.accounts.balance}</p><p className="text-3xl font-bold">{formatINR(Number(a.balance), locale)}</p></Card>
        <Card className="p-4"><p className="text-xs text-ink-soft">{t.accounts.opening}</p><p className="text-xl font-semibold">{formatINR(Number(a.opening_balance), locale)}</p><p className="text-xs text-ink-soft">{formatDay(a.opening_date + "T00:00:00+05:30", locale)}</p></Card>
        <Card className="p-4"><p className="text-xs text-ink-soft">{t.accounts.pendingIn} / {t.accounts.pendingOut}</p><p className="text-sm font-semibold">{formatINR(Number(a.pending_in), locale)} / {formatINR(Number(a.pending_out), locale)}</p>
          {(Number(a.pending_in) > 0 || Number(a.pending_out) > 0) && <Link href="/accounts/cheques" className="text-xs text-brand-700 hover:underline">{t.accounts.cheques}</Link>}</Card>
      </section>
      <Card className="overflow-hidden">
        <CardHeader title={t.accounts.statement} />
        {!rows?.length ? <EmptyState icon={<Landmark className="h-5 w-5" />} title={t.accounts.noEntries} /> : (<>
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-4 py-3">{t.txn.date}</th><th className="px-4 py-3">{t.txn.code}</th><th className="px-4 py-3">{t.txn.category}</th><th className="px-4 py-3 text-right">{t.txn.amount}</th><th className="px-4 py-3 text-right">{t.accounts.running}</th></tr></thead>
            <tbody className="divide-y divide-surface-line">{rows.map((r) => {
              const d = Number(r.delta); const cat = locale === "gu" && r.category_name_gu ? r.category_name_gu : r.category_name; return (
              <tr key={`${r.txn_id}-${d}`} className="hover:bg-surface-muted/60">
                <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{formatDay(r.txn_date + "T00:00:00+05:30", locale)}</td>
                <td className="px-4 py-3"><Link href={`/transactions/${r.txn_id}`} className="font-medium hover:text-brand-700">{r.txn_code}</Link><div className="text-xs text-ink-soft">{r.payer_name ?? r.payee_name ?? ""}</div></td>
                <td className="px-4 py-3"><Badge tone={r.type === "income" ? "green" : r.type === "expense" ? "red" : "brand"}>{t.txn.types[r.type as keyof typeof t.txn.types]}</Badge> <span className="text-xs text-ink-soft">{cat}</span></td>
                <td className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${d >= 0 ? "text-emerald-700" : "text-red-700"}`}>{d >= 0 ? "+" : "−"}{formatINR(Math.abs(d), locale)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right">{formatINR(Number(r.running_balance), locale)}</td></tr>); })}</tbody></table></div>
          <Pagination t={t} locale={locale} basePath={`/accounts/${id}`} params={{}} page={page} pageSize={PAGE_SIZE} total={count ?? 0} />
        </>)}
      </Card>
    </div>
  );
}
