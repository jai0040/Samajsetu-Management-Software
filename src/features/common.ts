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

/** Maps database guard messages (raised by the ledger triggers) to localized feedback keys. */
export function mapFinanceError(e: { code?: string; message?: string } | null): string {
  const m = e?.message ?? "";
  if (/Insufficient balance/i.test(m)) return "insufficient";
  if (/Future-dated/i.test(m)) return "futureDate";
  if (/before the (destination )?account opening date/i.test(m)) return "beforeOpening";
  if (/not active/i.test(m)) return "accountInactive";
  if (/must use a cash account|requires a bank account/i.test(m)) return "methodAccount";
  if (/Only a Super Admin/i.test(m)) return "onlyAdmin";
  if (/Opening balance, date and type/i.test(m)) return "openingLocked";
  if (/zero balance|pending cheques/i.test(m)) return "cannotArchiveAccount";
  if (/Cancelled transactions|posted transaction cannot|Financial fields/i.test(m)) return "immutable";
  if (/reason/i.test(m)) return "reasonNeeded";
  if (e?.code === "23505") return "duplicate";
  if (e?.code === "42501") return "forbidden";
  return "saveFailed";
}
export const FINANCE_ROLES = ["super_admin", "treasurer"] as const;
