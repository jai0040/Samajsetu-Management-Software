import { Home, Users, UserCheck, CalendarDays, TrendingUp, TrendingDown, Wallet, Receipt, Info } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { canViewFinance, canViewPeople } from "@/lib/permissions";
import { getPeopleStats } from "@/features/dashboard/queries";
import { formatNumber, formatINR } from "@/lib/utils";
import { formatDateTime, formatDay, istToday } from "@/lib/datetime";
import Link from "next/link";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const profile = await requireRole();
  const sp = await searchParams;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const people = canViewPeople(profile.role);
  const finance = canViewFinance(profile.role);
  const stats = people ? await getPeopleStats(supabase) : null;
  const n = (v: number | null | undefined) => (v == null ? null : formatNumber(v, locale));
  const na = t.dashboard.notAvailable;
  const d = t.dashboard;
  const today = istToday(); const range = ["month", "year", "all"].includes(sp.range ?? "") ? sp.range! : "month";
  const from = range === "month" ? `${today.slice(0, 7)}-01` : range === "year" ? `${today.slice(0, 4)}-01-01` : null;
  const [fin, bal, recent] = finance ? await Promise.all([
    supabase.rpc("finance_summary", { p_from: from, p_to: today }),
    supabase.from("account_balances").select("balance").eq("is_active", true).is("archived_at", null),
    supabase.from("transaction_list").select("id, txn_code, type, amount, txn_date, payer_name, payee_name, member_display, status, is_effective, account_name, to_account_name").order("created_at", { ascending: false }).limit(6),
  ]) : [null, null, null];
  const summary = Array.isArray(fin?.data) ? fin!.data[0] : fin?.data;
  const totalBalance = bal?.error || !bal?.data ? null : bal.data.reduce((acc, a) => acc + Math.round(Number(a.balance) * 100), 0) / 100;
  const money = (v: unknown) => (v === undefined || v === null || fin?.error ? null : formatINR(Number(v), locale));
  const { data: upcoming } = people
    ? await supabase.from("meetings").select("id, title, starts_at, venue").is("archived_at", null).eq("status", "scheduled").gte("starts_at", new Date().toISOString()).order("starts_at").limit(5)
    : { data: null };
  const pending = (title: string, icon: React.ReactNode) => (
    <Card>
      <CardHeader title={title} />
      <EmptyState icon={icon} title={t.common.comingSoon} hint={d.pendingModule} />
    </Card>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{d.welcome}, {profile.full_name}</h1>
        <p className="text-sm text-ink-soft">{d.overview}</p>
      </div>

      {finance && <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label={t.txn.date}>
        {(["month", "year", "all"] as const).map((r) => <Link key={r} href={`/dashboard?range=${r}`} aria-current={range === r ? "true" : undefined} className={`rounded-lg px-3 py-1.5 font-medium ${range === r ? "bg-brand-600 text-white" : "border border-surface-line bg-white text-ink-soft hover:bg-surface-muted"}`}>{r === "month" ? t.txn.rangeMonth : r === "year" ? t.txn.rangeYear : t.txn.rangeAll}</Link>)}
        <span className="text-xs text-ink-soft">{t.txn.rangeNote}</span>
      </div>}

      <section aria-label={d.title} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {people && stats && (<>
          <StatCard label={d.totalFamilies} value={n(stats.families)} unavailable={na} icon={<Home className="h-6 w-6" />} />
          <StatCard label={d.totalMembers} value={n(stats.members)} unavailable={na} icon={<Users className="h-6 w-6" />} />
          <StatCard label={d.activeMembers} value={n(stats.activeMembers)} unavailable={na} icon={<UserCheck className="h-6 w-6" />} />
          <StatCard label={d.totalMeetings} value={n(stats.meetings)} unavailable={na} icon={<CalendarDays className="h-6 w-6" />} />
        </>)}
        {finance && (<>
          <StatCard label={d.totalIncome} value={money(summary?.income)} unavailable={na} icon={<TrendingUp className="h-6 w-6" />} />
          <StatCard label={d.totalExpenses} value={money(summary?.expense)} unavailable={na} icon={<TrendingDown className="h-6 w-6" />} />
          <StatCard label={d.balance} value={totalBalance === null ? null : formatINR(totalBalance, locale)} unavailable={na} icon={<Wallet className="h-6 w-6" />} />
        </>)}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {finance && (
          <Card>
            <CardHeader title={d.recentTransactions} action={<Link href="/accounts" className="text-sm font-semibold text-brand-700 hover:underline">{t.nav.accounts}</Link>} />
            {!recent?.data?.length ? <EmptyState icon={<Receipt className="h-5 w-5" />} title={t.txn.emptyIncome} /> : (
              <ul className="divide-y divide-surface-line">{recent.data.map((r) => (
                <li key={r.id}><Link href={`/transactions/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted/60">
                  <span className="min-w-0"><span className="block truncate font-medium">{r.type === "transfer" ? `${r.account_name} → ${r.to_account_name}` : (r.member_display ?? r.payer_name ?? r.payee_name ?? t.txn.types[r.type as keyof typeof t.txn.types])}</span>
                    <span className="block text-xs text-ink-soft">{t.txn.types[r.type as keyof typeof t.txn.types]} · {formatDay(r.txn_date + "T00:00:00+05:30", locale)}{r.status === "cancelled" ? ` · ${t.txn.states.cancelled}` : !r.is_effective ? ` · ${t.txn.notCounted}` : ""}</span></span>
                  <span className={`shrink-0 font-semibold ${r.type === "income" ? "text-emerald-700" : r.type === "expense" ? "text-red-700" : ""} ${r.status === "cancelled" ? "line-through opacity-60" : ""}`}>{r.type === "income" ? "+" : r.type === "expense" ? "−" : ""}{formatINR(Number(r.amount), locale)}</span></Link></li>))}</ul>)}
          </Card>)}
        {people && (
          <Card>
            <CardHeader title={d.upcomingMeetings} action={<Link href="/meetings" className="text-sm font-semibold text-brand-700 hover:underline">{t.nav.meetings}</Link>} />
            {!upcoming?.length ? <EmptyState icon={<CalendarDays className="h-5 w-5" />} title={t.table.noResults} /> : (
              <ul className="divide-y divide-surface-line">
                {upcoming.map((m) => <li key={m.id}><Link href={`/meetings/${m.id}`} className="block px-5 py-3 hover:bg-surface-muted/60"><span className="block font-medium">{m.title}</span><span className="block text-xs text-ink-soft">{formatDateTime(m.starts_at, locale)}{m.venue ? ` · ${m.venue}` : ""}</span></Link></li>)}
              </ul>)}
          </Card>)}
        {pending(d.recentActivity, <Info className="h-5 w-5" />)}
      </div>
    </div>
  );
}
