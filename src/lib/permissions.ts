import type { UserRole } from "@/types";

export type NavKey =
  | "dashboard" | "families" | "members" | "familyTree" | "meetings" | "income" | "expenses"
  | "accounts" | "reports" | "users" | "settings" | "auditLogs";

const ALL_STAFF: UserRole[] = ["super_admin", "secretary", "treasurer"];

/** Single source of truth for page-level access. Mirrors DB-level RLS policies added per module. */
export const ROUTE_ACCESS: Record<NavKey, { href: string; roles: UserRole[] }> = {
  dashboard:  { href: "/dashboard",  roles: ALL_STAFF },
  families:   { href: "/families",   roles: ["super_admin", "secretary"] },
  members:    { href: "/members",    roles: ["super_admin", "secretary"] },
  familyTree: { href: "/family-tree",roles: ["super_admin", "secretary"] },
  meetings:   { href: "/meetings",   roles: ["super_admin", "secretary"] },
  income:     { href: "/income",     roles: ["super_admin", "treasurer"] },
  expenses:   { href: "/expenses",   roles: ["super_admin", "treasurer"] },
  accounts:   { href: "/accounts",   roles: ["super_admin", "treasurer"] },
  reports:    { href: "/reports",    roles: ALL_STAFF },
  users:      { href: "/users",      roles: ["super_admin"] },
  settings:   { href: "/settings",   roles: ["super_admin"] },
  auditLogs:  { href: "/audit-logs", roles: ["super_admin"] },
};

export const can = (role: UserRole, key: NavKey) => ROUTE_ACCESS[key].roles.includes(role);
export const canViewFinance = (role: UserRole) => role === "super_admin" || role === "treasurer";
export const canViewPeople = (role: UserRole) => role === "super_admin" || role === "secretary";
