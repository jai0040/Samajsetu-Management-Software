import { Home, Users, UserCheck, CalendarDays, TrendingUp, TrendingDown, Wallet, Receipt, Info } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { canViewFinance, canViewPeople } from "@/lib/permissions";
import { getPeopleStats } from "@/features/dashboard/queries";
import { formatNumber } from "@/lib/utils";
import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const profile = await requireRole();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const people = canViewPeople(profile.role);
  const finance = canViewFinance(profile.role);
  const stats = people ? await getPeopleStats(supabase) : null;
  const n = (v: number | null | undefined) => (v == null ? null : formatNumber(v, locale));
  const na = t.dashboard.notAvailable;
  const d = t.dashboard;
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

      <section aria-label={d.title} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {people && stats && (<>
          <StatCard label={d.totalFamilies} value={n(stats.families)} unavailable={na} icon={<Home className="h-6 w-6" />} />
          <StatCard label={d.totalMembers} value={n(stats.members)} unavailable={na} icon={<Users className="h-6 w-6" />} />
          <StatCard label={d.activeMembers} value={n(stats.activeMembers)} unavailable={na} icon={<UserCheck className="h-6 w-6" />} />
          <StatCard label={d.totalMeetings} value={n(stats.meetings)} unavailable={na} icon={<CalendarDays className="h-6 w-6" />} />
        </>)}
        {finance && (<>
          {/* Financial figures come from the unified ledger (Phase 4); null until then. */}
          <StatCard label={d.totalIncome} value={null} unavailable={na} icon={<TrendingUp className="h-6 w-6" />} />
          <StatCard label={d.totalExpenses} value={null} unavailable={na} icon={<TrendingDown className="h-6 w-6" />} />
          <StatCard label={d.balance} value={null} unavailable={na} icon={<Wallet className="h-6 w-6" />} />
        </>)}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {finance && pending(d.recentTransactions, <Receipt className="h-5 w-5" />)}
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
