import Link from "next/link";
import { Plus, HandCoins, Receipt } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch, parsePage, pickSort } from "@/lib/search";
import { formatINR } from "@/lib/utils";
import { formatDay } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Toolbar, toolbarField } from "@/components/ui/toolbar";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { Flash } from "@/components/ui/flash";

const PAGE_SIZE = 25;
const SORTS = ["txn_date", "amount", "created_at"] as const;
export type ListSP = { q?: string; from?: string; to?: string; category?: string; account?: string; method?: string; state?: string; meeting?: string; sort?: string; dir?: string; page?: string; msg?: string; err?: string };
const isUuid = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v);
const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function TransactionListPage({ type, sp }: { type: "income" | "expense"; sp: ListSP }) {
  await requireRole([...FINANCE_ROLES]);
  const { t, locale } = await getT(); const supabase = await createClient();
  const q = sanitizeSearch(sp.q).toLowerCase(); const sort = pickSort(sp.sort, SORTS, "txn_date"); const dir = sp.dir === "asc" ? "asc" : "desc"; const page = parsePage(sp.page);
  const category = isUuid(sp.category) ? sp.category! : ""; const account = isUuid(sp.account) ? sp.account! : ""; const meeting = isUuid(sp.meeting) ? sp.meeting! : "";
  const method = ["cash", "bank_transfer", "upi", "cheque", "other"].includes(sp.method ?? "") ? sp.method! : "";
  const state = ["cancelled", "pending_cheque", "pending_approval"].includes(sp.state ?? "") ? sp.state! : "";
  const from = isDate(sp.from) ? sp.from! : ""; const to = isDate(sp.to) ? sp.to! : "";

  const [{ data: cats }, { data: accts }] = await Promise.all([
    supabase.from("transaction_categories").select("id, name, name_gu").eq("kind", type).eq("is_active", true).order("sort_order"),
    supabase.from("accounts").select("id, name").is("archived_at", null).order("name"),
  ]);
  let query = supabase.from("transaction_list").select("id, txn_code, txn_date, amount, receipt_no, payer_name, payee_name, member_display, category_name, category_name_gu, account_name, payment_method, cheque_status, approval_status, status, is_effective, meeting_title", { count: "exact" }).eq("type", type);
  if (q) query = query.ilike("search_text", `%${q}%`);
  if (from) query = query.gte("txn_date", from); if (to) query = query.lte("txn_date", to);
  if (category) query = query.eq("category_id", category); if (account) query = query.eq("account_id", account);
  if (method) query = query.eq("payment_method", method); if (meeting) query = query.eq("meeting_id", meeting);
  if (state === "cancelled") query = query.eq("status", "cancelled");
  if (state === "pending_cheque") query = query.eq("status", "posted").eq("cheque_status", "pending");
  if (state === "pending_approval") query = query.eq("status", "posted").eq("approval_status", "pending");
  const off = (page - 1) * PAGE_SIZE;
  const [{ data: rows, count, error }, { data: tot }] = await Promise.all([
    query.order(sort, { ascending: dir === "asc" }).order("id").range(off, off + PAGE_SIZE - 1),
    supabase.rpc("txn_list_total", { p_type: type, p_from: from || null, p_to: to || null, p_category: category || null, p_account: account || null, p_method: method || null, p_meeting: meeting || null, p_q: q || null }),
  ]);
  const total = Array.isArray(tot) ? tot[0] : tot;
  const isIncome = type === "income"; const base = isIncome ? "/income" : "/expenses";
  const filtered = !!(q || from || to || category || account || method || state || meeting);

  return (
    <div className="space-y-5">
      <PageHeader title={isIncome ? t.txn.incomeTitle : t.txn.expenseTitle} actions={<LinkButton href={`${base}/new${meeting ? `?meeting=${meeting}` : ""}`}><Plus className="h-4 w-4" />{isIncome ? t.txn.addIncome : t.txn.addExpense}</LinkButton>} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      <Toolbar t={t} action={base} q={q} placeholder={t.txn.searchPlaceholder} hidden={{ meeting }} sort={sort} dir={dir}
        sortOptions={[{ value: "txn_date", label: t.txn.date }, { value: "amount", label: t.txn.amount }, { value: "created_at", label: t.txn.createdAt }]}>
        <input type="date" name="from" defaultValue={from} aria-label={t.txn.from} className={toolbarField} />
        <input type="date" name="to" defaultValue={to} aria-label={t.txn.to} className={toolbarField} />
        <select name="category" defaultValue={category} aria-label={t.txn.category} className={toolbarField}><option value="">{t.txn.category}</option>{(cats ?? []).map((c) => <option key={c.id} value={c.id}>{locale === "gu" && c.name_gu ? c.name_gu : c.name}</option>)}</select>
        <select name="account" defaultValue={account} aria-label={t.txn.account} className={toolbarField}><option value="">{t.txn.account}</option>{(accts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <select name="method" defaultValue={method} aria-label={t.txn.method} className={toolbarField}><option value="">{t.txn.method}</option>{(["cash", "bank_transfer", "upi", "cheque", "other"] as const).map((m) => <option key={m} value={m}>{t.txn.methods[m]}</option>)}</select>
        <select name="state" defaultValue={state} aria-label={t.txn.status} className={toolbarField}><option value="">{t.txn.stateFilter.all}</option>{(["cancelled", "pending_cheque", "pending_approval"] as const).map((s) => <option key={s} value={s}>{t.txn.stateFilter[s]}</option>)}</select>
      </Toolbar>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="p-4"><p className="text-xs text-ink-soft">{t.txn.totalCounted}</p><p className="text-2xl font-bold">{formatINR(Number(total?.total ?? 0), locale)}</p></Card>
        <Card className="p-4"><p className="text-xs text-ink-soft">{t.txn.entries}</p><p className="text-2xl font-bold">{Number(total?.cnt ?? 0).toLocaleString(locale === "gu" ? "gu-IN" : "en-IN")}</p></Card>
      </div>
      <p className="text-xs text-ink-soft">{t.txn.effectiveHint}</p>

      <Card className="overflow-hidden">
        {error ? <p role="alert" className="p-6 text-sm text-red-600">{t.common.errorGeneric}</p>
        : !rows?.length ? <EmptyState icon={isIncome ? <HandCoins className="h-5 w-5" /> : <Receipt className="h-5 w-5" />} title={filtered ? t.table.noResults : isIncome ? t.txn.emptyIncome : t.txn.emptyExpense} />
        : (<>
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-ink-soft"><tr>
              <th className="px-4 py-3">{t.txn.date}</th><th className="px-4 py-3">{isIncome ? t.txn.payer : t.txn.payee}</th><th className="hidden px-4 py-3 md:table-cell">{t.txn.category}</th>
              <th className="hidden px-4 py-3 lg:table-cell">{t.txn.account}</th><th className="px-4 py-3">{t.txn.status}</th><th className="px-4 py-3 text-right">{t.txn.amount}</th></tr></thead>
            <tbody className="divide-y divide-surface-line">
              {rows.map((r) => (
                <tr key={r.id} className={`hover:bg-surface-muted/60 ${r.status === "cancelled" ? "opacity-60" : ""}`}>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{formatDay(r.txn_date + "T00:00:00+05:30", locale)}</td>
                  <td className="px-4 py-3"><Link href={`/transactions/${r.id}`} className="font-medium hover:text-brand-700">{(isIncome ? r.member_display ?? r.payer_name : r.payee_name) ?? "—"}</Link>
                    <div className="text-xs text-ink-soft">{r.txn_code}{r.receipt_no ? ` · ${r.receipt_no}` : ""}{r.meeting_title ? ` · ${r.meeting_title}` : ""}</div></td>
                  <td className="hidden px-4 py-3 md:table-cell">{locale === "gu" && r.category_name_gu ? r.category_name_gu : r.category_name}</td>
                  <td className="hidden px-4 py-3 lg:table-cell">{r.account_name}<div className="text-xs text-ink-soft">{t.txn.methods[r.payment_method as keyof typeof t.txn.methods]}</div></td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1">
                    {r.status === "cancelled" ? <Badge tone="gray">{t.txn.states.cancelled}</Badge>
                      : r.approval_status === "pending" ? <Badge tone="brand">{t.txn.approvals.pending}</Badge>
                      : r.approval_status === "rejected" ? <Badge tone="red">{t.txn.approvals.rejected}</Badge>
                      : r.payment_method === "cheque" ? <Badge tone={r.cheque_status === "cleared" ? "green" : r.cheque_status === "bounced" ? "red" : "brand"}>{t.txn.chequeStates[r.cheque_status as keyof typeof t.txn.chequeStates]}</Badge>
                      : <Badge tone="green">{t.txn.states.posted}</Badge>}
                  </div></td>
                  <td className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${r.status === "cancelled" ? "line-through" : ""}`}>{formatINR(Number(r.amount), locale)}</td>
                </tr>))}
            </tbody></table></div>
          <Pagination t={t} locale={locale} basePath={base} params={{ q, from, to, category, account, method, state, meeting, sort, dir }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} />
        </>)}
      </Card>
    </div>
  );
}

/** Shared data loader for the "new income/expense" pages. */
export async function loadFormData(type: "income" | "expense") {
  const supabase = await createClient();
  const [{ data: cats }, { data: bal }] = await Promise.all([
    supabase.from("transaction_categories").select("id, name, name_gu").eq("kind", type).eq("is_active", true).order("sort_order"),
    supabase.from("account_balances").select("account_id, name, type, balance").is("archived_at", null).eq("is_active", true).order("name"),
  ]);
  return { categories: cats ?? [], accounts: (bal ?? []).map((a) => ({ id: a.account_id as string, name: a.name as string, type: a.type as "cash" | "bank", balance: Number(a.balance) })) };
}
