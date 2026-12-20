import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { AppShell } from "@/components/layout/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(); // server-side: valid session + active profile
  const { t, locale } = await getT();
  return (
    <I18nProvider t={t} locale={locale}>
      <AppShell fullName={profile.full_name} role={profile.role}>{children}</AppShell>
    </I18nProvider>
  );
}
