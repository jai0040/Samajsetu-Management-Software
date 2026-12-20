import type { SupabaseClient } from "@supabase/supabase-js";

/** Exact row count, or null if the table does not exist yet / is not readable. Never fabricates a number. */
async function count(supabase: SupabaseClient, table: string, filter?: (q: any) => any): Promise<number | null> {
  let q = supabase.from(table).select("id", { count: "exact", head: true });
  if (filter) q = filter(q);
  const { count: c, error } = await q;
  return error ? null : c ?? 0;
}

export interface DashboardStats {
  families: number | null; members: number | null; activeMembers: number | null; meetings: number | null;
}
export async function getPeopleStats(supabase: SupabaseClient): Promise<DashboardStats> {
  const [families, members, activeMembers, meetings] = await Promise.all([
    count(supabase, "families", (q) => q.is("archived_at", null)),
    count(supabase, "members", (q) => q.is("archived_at", null)),
    count(supabase, "members", (q) => q.is("archived_at", null).eq("status", "active")),
    count(supabase, "meetings", (q) => q.is("archived_at", null)),
  ]);
  return { families, members, activeMembers, meetings };
}
