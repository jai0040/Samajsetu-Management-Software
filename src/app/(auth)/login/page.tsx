import { Landmark } from "lucide-react";
import { getT } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { LoginForm } from "@/features/auth/login-form";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

export default async function LoginPage() {
  const { t, locale } = await getT();
  return (
    <I18nProvider t={t} locale={locale}>
      <main className="grid min-h-dvh lg:grid-cols-2">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-brand-800 p-12 text-white lg:flex">
          <div className="flex items-center gap-3 text-xl font-bold"><Landmark className="h-7 w-7" />{t.app.name}</div>
          <div>
            <h1 className="text-4xl font-bold leading-tight">{t.app.tagline}</h1>
            <p className="mt-4 max-w-md text-brand-100">{t.login.restricted}</p>
          </div>
          <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-white/10" />
        </section>
        <section className="flex flex-col px-5 py-6 sm:px-10">
          <div className="flex justify-end"><LanguageSwitcher /></div>
          <div className="m-auto w-full max-w-sm py-10">
            <div className="mb-8 flex items-center gap-2 text-lg font-bold text-brand-700 lg:hidden"><Landmark className="h-6 w-6" />{t.app.name}</div>
            <h2 className="text-2xl font-bold text-ink">{t.login.title}</h2>
            <p className="mb-8 mt-1 text-sm text-ink-soft">{t.login.subtitle}</p>
            <LoginForm />
          </div>
        </section>
      </main>
    </I18nProvider>
  );
}
