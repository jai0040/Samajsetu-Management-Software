import { LayoutDashboard, Home, Users, GitBranch, CalendarDays, HandCoins, Receipt, Landmark, BarChart3, ShieldCheck, Settings, ScrollText, type LucideIcon } from "lucide-react";
import type { NavKey } from "@/lib/permissions";

export const NAV_ITEMS: { key: NavKey; icon: LucideIcon }[] = [
  { key: "dashboard", icon: LayoutDashboard }, { key: "families", icon: Home }, { key: "members", icon: Users },
  { key: "familyTree", icon: GitBranch }, { key: "meetings", icon: CalendarDays }, { key: "income", icon: HandCoins },
  { key: "expenses", icon: Receipt }, { key: "accounts", icon: Landmark }, { key: "reports", icon: BarChart3 },
  { key: "users", icon: ShieldCheck }, { key: "settings", icon: Settings }, { key: "auditLogs", icon: ScrollText },
];
