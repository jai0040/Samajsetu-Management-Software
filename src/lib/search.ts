/** Makes user text safe for PostgREST `or(...)` / `ilike` filters (strips filter-syntax and wildcard characters). */
export function sanitizeSearch(input: string | undefined | null, max = 60): string {
  return (input ?? "").replace(/[,()%*_\\:"'`;]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
export function parsePage(v: string | undefined, fallback = 1) {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n > 0 && n < 100000 ? n : fallback;
}
export function pickSort<T extends string>(v: string | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}
