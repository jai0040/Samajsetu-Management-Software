import { notFound } from "next/navigation";
import { Hammer } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { ROUTE_ACCESS, type NavKey } from "@/lib/permissions";
import { Card, EmptyState } from "@/components/ui/card";

/** Role-guarded landing for modules that are not built yet. Clearly labelled; contains no fake data. */
export default async function ModulePlaceholder({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const entry = (Object.entries(ROUTE_ACCESS) as [NavKey, (typeof ROUTE_ACCESS)[NavKey]][]).find(([, v]) => v.href === `/${module}`);
  if (!entry) notFound();
  const [key, cfg] = entry;
  await requireRole(cfg.roles);
  const { t } = await getT();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t.nav[key]}</h1>
      <Card><EmptyState icon={<Hammer className="h-5 w-5" />} title={t.common.comingSoon} /></Card>
    </div>
  );
}
