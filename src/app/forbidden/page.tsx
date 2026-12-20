import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getT } from "@/lib/i18n";

export default async function Forbidden() {
  const { t } = await getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <ShieldAlert className="h-12 w-12 text-brand-600" />
      <h1 className="text-2xl font-bold">{t.forbidden.title}</h1>
      <p className="text-ink-soft">{t.forbidden.body}</p>
      <Link href="/dashboard" className="mt-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">{t.nav.dashboard}</Link>
    </main>
  );
}
