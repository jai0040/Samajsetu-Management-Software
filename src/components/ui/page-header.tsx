import Link from "next/link";
import type { ReactNode } from "react";
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0"><h1 className="truncate text-2xl font-bold tracking-tight">{title}</h1>{subtitle && <p className="text-sm text-ink-soft">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
export function LinkButton({ href, children, variant = "primary" }: { href: string; children: ReactNode; variant?: "primary" | "secondary" }) {
  const v = variant === "primary" ? "bg-brand-600 text-white hover:bg-brand-700 shadow-sm" : "border border-surface-line bg-white text-ink hover:bg-surface-muted";
  return <Link href={href} className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${v}`}>{children}</Link>;
}
