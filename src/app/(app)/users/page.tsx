import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { Card, EmptyState } from "@/components/ui/card";

export default async function UsersPage() {
  await requireRole(["super_admin"]);
  const { t } = await getT();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t.users.title}</h1>
      <Card><EmptyState icon={<ShieldCheck className="h-5 w-5" />} title={t.common.comingSoon} hint={t.users.pending} /></Card>
    </div>
  );
}
