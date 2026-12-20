import type { ZodError } from "zod";
export const PEOPLE_ROLES = ["super_admin", "secretary"] as const;
export interface FormState { error?: string; fieldErrors?: Record<string, string> }

export function zodFieldErrors(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) { const k = String(i.path[0] ?? "_"); if (!out[k]) out[k] = i.message; }
  return out;
}
/** FormData → plain object, ignoring File entries and Next's internal $ACTION_* fields. */
export function formToObject(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {};
  fd.forEach((v, k) => { if (typeof v === "string" && !k.startsWith("$ACTION")) o[k] = v; });
  return o;
}
export type DbErrorKey = "duplicate" | "cycle" | "notFound" | "forbidden" | "saveFailed";
export function mapDbError(e: { code?: string; message?: string } | null): DbErrorKey {
  if (!e) return "saveFailed";
  if (e.code === "23505") return "duplicate";
  if (e.code === "23514" && /circular/i.test(e.message ?? "")) return "cycle";
  if (e.code === "42501") return "forbidden";
  return "saveFailed";
}
