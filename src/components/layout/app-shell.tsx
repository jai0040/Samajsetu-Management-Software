"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Landmark, Menu, X, Search, LogOut } from "lucide-react";
import { NAV_ITEMS } from "./nav-config";
import { LanguageSwitcher } from "./language-switcher";
import { ROUTE_ACCESS } from "@/lib/permissions";
import { useI18n } from "@/lib/i18n/client";
import { signOut } from "@/features/auth/actions";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

interface Props { fullName: string; role: UserRole; children: React.ReactNode }

export function AppShell({ fullName, role, children }: Props) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [open]);

  const canSearch = role === "super_admin" || role === "secretary";
  const items = NAV_ITEMS.filter((n) => ROUTE_ACCESS[n.key].roles.includes(role));
  const initials = fullName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  const nav = (
    <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {items.map(({ key, icon: Icon }) => {
        const href = ROUTE_ACCESS[key].href;
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link key={key} href={href} aria-current={active ? "page" : undefined}
            className={cn("flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
              active ? "bg-brand-50 text-brand-700" : "text-ink-soft hover:bg-surface-muted hover:text-ink")}>
            <Icon className="h-5 w-5 shrink-0" />{t.nav[key]}
          </Link>
        );
      })}
    </nav>
  );
  const brand = (
    <div className="flex h-16 items-center gap-2.5 border-b border-surface-line px-5 text-lg font-bold text-brand-700">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white"><Landmark className="h-5 w-5" /></span>{t.app.name}
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64 print:pl-0">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-surface-line bg-white lg:flex print:hidden">{brand}{nav}</aside>

      {/* Mobile drawer */}
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl transition-transform lg:hidden", open ? "translate-x-0" : "-translate-x-full")}
        aria-hidden={!open}>
        <div className="flex items-center justify-between">{brand}
          <button type="button" aria-label={t.common.closeMenu} onClick={() => setOpen(false)} className="mr-3 flex h-10 w-10 items-center justify-center rounded-lg hover:bg-surface-muted"><X className="h-5 w-5" /></button>
        </div>
        {nav}
      </aside>

      <header className="sticky top-0 z-20 flex print:hidden h-16 items-center gap-3 border-b border-surface-line bg-white/90 px-4 backdrop-blur sm:px-6">
        <button type="button" aria-label={t.common.openMenu} onClick={() => setOpen(true)} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-surface-muted lg:hidden"><Menu className="h-5 w-5" /></button>
        {canSearch && (
          <form role="search" action="/members" method="get" className="relative hidden max-w-md flex-1 sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <input type="search" name="q" maxLength={60} placeholder={t.members.searchPlaceholder} aria-label={t.common.search}
              className="h-10 w-full rounded-lg border border-surface-line bg-surface-muted pl-9 pr-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-200" />
          </form>
        )}
        <div className="ml-auto flex items-center gap-3">
          <LanguageSwitcher />
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700" aria-hidden>{initials}</span>
            <div className="hidden leading-tight md:block">
              <p className="max-w-40 truncate text-sm font-semibold text-ink">{fullName}</p>
              <p className="text-xs text-ink-soft">{t.roles[role]}</p>
            </div>
          </div>
          <form action={signOut}>
            <button type="submit" aria-label={t.common.logout} title={t.common.logout} className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft hover:bg-surface-muted hover:text-red-600"><LogOut className="h-5 w-5" /></button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
