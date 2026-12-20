import type { ReactNode } from "react";
import { Card } from "./card";

/** value === null means "data source not available yet" – never shows fake numbers. */
export function StatCard({ label, value, icon, unavailable }: { label: string; value: string | null; icon: ReactNode; unavailable: string }) {
  return (
    <Card className="flex items-center gap-4 p-5">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">{icon}</div>
      <div className="min-w-0">
        <p className="truncate text-sm text-ink-soft">{label}</p>
        {value === null
          ? <p className="text-base font-medium text-ink-mute">{unavailable}</p>
          : <p className="truncate text-2xl font-bold tracking-tight text-ink">{value}</p>}
      </div>
    </Card>
  );
}
