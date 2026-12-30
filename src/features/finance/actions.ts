"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { transactionSchema, transferSchema, accountSchema, reconcileSchema, reasonSchema } from "@/validation/finance";
import { FINANCE_ROLES, formToObject, zodFieldErrors, mapFinanceError, type FormState } from "@/features/common";
import { validateFile, putFile, FINANCE_BUCKET } from "@/lib/storage";

const uuid = z.string().uuid();
const bad = (id: string) => !uuid.safeParse(id).success;
const RETURN_PATHS = ["/accounts/cheques", "/accounts"] as const;
type T = Awaited<ReturnType<typeof getT>>["t"];
const fbMsg = (t: T, key: string) => (t.feedback as Record<string, string>)[key] ?? t.feedback.saveFailed;
const refresh = (extra: string[] = []) => { for (const p of ["/dashboard", "/accounts", "/income", "/expenses", "/accounts/cheques", ...extra]) revalidatePath(p); };

// ---- income / expense ------------------------------------------------------------------------
export async function createTransaction(type: "income" | "expense", _prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  if (type !== "income" && type !== "expense") return { error: t.feedback.saveFailed };
  const parsed = transactionSchema(t, type).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const d = parsed.data;
  const supabase = await createClient();
  const row = {
    type, txn_date: d.txn_date, amount: d.amount, category_id: d.category_id, account_id: d.account_id, payment_method: d.payment_method,
    member_id: type === "income" ? d.member_id : null, payer_name: type === "income" ? d.payer_name : null, payee_name: type === "expense" ? d.payee_name : null,
    reference_number: d.reference_number, cheque_number: d.payment_method === "cheque" ? d.cheque_number : null, cheque_date: d.payment_method === "cheque" ? d.cheque_date : null,
    meeting_id: d.meeting_id, notes: d.notes, idempotency_key: d.idempotency_key ?? null, created_by: profile.id,
  };
  const { data, error } = await supabase.from("transactions").insert(row).select("id").single();
  if (error || !data) {
    // Double-click / retry of the same form: take the user to the entry that already exists instead of failing.
    if (error?.code === "23505" && d.idempotency_key) {
      const { data: existing } = await supabase.from("transactions").select("id").eq("idempotency_key", d.idempotency_key).maybeSingle();
      if (existing) redirect(`/transactions/${existing.id}?msg=saved`);
    }
    return { error: fbMsg(t, mapFinanceError(error)) };
  }
  refresh(d.meeting_id ? [`/meetings/${d.meeting_id}`] : []);
  redirect(`/transactions/${data.id}?msg=saved`);
}

export async function createTransfer(_prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  const parsed = transferSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const d = parsed.data; const supabase = await createClient();
  const { data, error } = await supabase.from("transactions").insert({
    type: "transfer", txn_date: d.txn_date, amount: d.amount, account_id: d.from_account, to_account_id: d.to_account,
    payment_method: "other", notes: d.notes, idempotency_key: d.idempotency_key ?? null, created_by: profile.id,
  }).select("id").single();
  if (error || !data) {
    if (error?.code === "23505" && d.idempotency_key) {
      const { data: existing } = await supabase.from("transactions").select("id").eq("idempotency_key", d.idempotency_key).maybeSingle();
      if (existing) redirect(`/transactions/${existing.id}?msg=saved`);
    }
    return { error: fbMsg(t, mapFinanceError(error)) };
  }
  refresh(); redirect(`/transactions/${data.id}?msg=saved`);
}

// ---- lifecycle -----------------------------------------------------------------------------------
export async function setChequeStatus(id: string, status: string, returnTo: string) {
  await requireRole([...FINANCE_ROLES]);
  const back = (RETURN_PATHS as readonly string[]).includes(returnTo) ? returnTo : `/transactions/${id}`;
  if (bad(id) || !["cleared", "bounced"].includes(status)) redirect(back);
  const supabase = await createClient(); const { t } = await getT();
  const { error } = await supabase.from("transactions").update({ cheque_status: status }).eq("id", id);
  refresh([`/transactions/${id}`]);
  redirect(`${back}?${error ? "err=" + mapFinanceError(error) : "msg=saved"}`);
}
export async function decideApproval(id: string, decision: string) {
  await requireRole(["super_admin"]);
  if (bad(id) || !["approved", "rejected"].includes(decision)) redirect("/expenses");
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").update({ approval_status: decision }).eq("id", id);
  refresh([`/transactions/${id}`]);
  redirect(`/transactions/${id}?${error ? "err=" + mapFinanceError(error) : "msg=saved"}`);
}
export async function cancelTransaction(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  if (bad(id)) return { error: t.feedback.notFound };
  const parsed = reasonSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.txn.errReason, fieldErrors: zodFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").update({ status: "cancelled", cancel_reason: parsed.data.reason }).eq("id", id);
  if (error) return { error: fbMsg(t, mapFinanceError(error)) };
  refresh([`/transactions/${id}`]); redirect(`/transactions/${id}?msg=saved`);
}
export async function uploadAttachment(txnId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  if (bad(txnId)) return { error: t.feedback.notFound };
  const check = await validateFile(fd.get("file"), "doc");
  if (!check) return { error: t.documents.errFile, fieldErrors: { file: t.documents.errFile } };
  if (!check.ok) { const m = check.reason === "tooLarge" ? t.feedback.fileTooLarge : check.reason === "type" ? t.feedback.fileType : t.feedback.fileInvalid; return { error: m, fieldErrors: { file: m } }; }
  const supabase = await createClient();
  const { data: tx } = await supabase.from("transactions").select("id").eq("id", txnId).maybeSingle();
  if (!tx) return { error: t.feedback.notFound };
  const path = await putFile(supabase, `transactions/${txnId}`, check, FINANCE_BUCKET);
  if (!path) return { error: t.feedback.saveFailed };
  const name = (fd.get("file") as File).name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || `file.${check.ext}`;
  const { error } = await supabase.from("transaction_attachments").insert({ transaction_id: txnId, file_name: name, storage_path: path, mime_type: check.mime, size_bytes: check.bytes.length });
  if (error) { await supabase.storage.from(FINANCE_BUCKET).remove([path]); return { error: t.feedback.saveFailed }; }
  revalidatePath(`/transactions/${txnId}`); return {};
}

// ---- accounts -----------------------------------------------------------------------------------------
export async function createAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  const parsed = accountSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const d = parsed.data; const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").insert({ ...d, bank_name: d.type === "bank" ? d.bank_name : null, account_last4: d.type === "bank" ? d.account_last4 : null, created_by: profile.id }).select("id").single();
  if (error || !data) return { error: fbMsg(t, mapFinanceError(error)), fieldErrors: error?.code === "23505" ? { name: t.feedback.duplicate } : undefined };
  refresh(); redirect(`/accounts/${data.id}?msg=saved`);
}
export async function updateAccount(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  if (bad(id)) return { error: t.feedback.notFound };
  const parsed = accountSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const d = parsed.data; const supabase = await createClient();
  const { error } = await supabase.from("accounts").update({ ...d, bank_name: d.type === "bank" ? d.bank_name : null, account_last4: d.type === "bank" ? d.account_last4 : null }).eq("id", id);
  if (error) return { error: fbMsg(t, mapFinanceError(error)) };
  refresh([`/accounts/${id}`]); redirect(`/accounts/${id}?msg=saved`);
}
export async function archiveAccount(id: string) {
  await requireRole([...FINANCE_ROLES]);
  if (bad(id)) redirect("/accounts");
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").update({ archived_at: new Date().toISOString() }).eq("id", id);
  refresh([`/accounts/${id}`]); redirect(error ? `/accounts/${id}?err=${mapFinanceError(error)}` : "/accounts?msg=archived");
}
export async function restoreAccount(id: string) {
  await requireRole([...FINANCE_ROLES]);
  if (bad(id)) redirect("/accounts");
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").update({ archived_at: null, is_active: true }).eq("id", id);
  refresh([`/accounts/${id}`]); redirect(`/accounts/${id}?${error ? "err=saveFailed" : "msg=restored"}`);
}

export async function reconcileAccount(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...FINANCE_ROLES]); const { t } = await getT();
  if (bad(id)) return { error: t.feedback.notFound };
  const parsed = reconcileSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const d = parsed.data; const supabase = await createClient();
  const { data: sys, error: e1 } = await supabase.rpc("account_balance_asof", { p_account: id, p_date: d.as_of_date });
  if (e1 || sys === null) return { error: t.feedback.saveFailed };
  const diffCents = Math.round((Number(d.statement_balance) - Number(sys)) * 100);
  let adjustmentId: string | null = null;
  if (diffCents !== 0 && d.post_adjustment === "on") {
    if (profile.role !== "super_admin") return { error: t.feedback.onlyAdmin };
    const { data: adj, error: e2 } = await supabase.from("transactions").insert({
      type: "adjustment", txn_date: d.as_of_date, amount: (Math.abs(diffCents) / 100).toFixed(2), account_id: id, adjustment_sign: diffCents > 0 ? 1 : -1,
      payment_method: "other", notes: `Reconciliation adjustment as of ${d.as_of_date}${d.notes ? ": " + d.notes : ""}`, created_by: profile.id,
    }).select("id").single();
    if (e2 || !adj) return { error: fbMsg(t, mapFinanceError(e2)) };
    adjustmentId = adj.id;
  }
  const { error } = await supabase.from("reconciliations").insert({ account_id: id, as_of_date: d.as_of_date, statement_balance: d.statement_balance, system_balance: sys, adjustment_txn_id: adjustmentId, notes: d.notes, reconciled_by: profile.id });
  if (error) return { error: t.feedback.saveFailed };
  refresh([`/accounts/${id}`, `/accounts/${id}/reconcile`]); redirect(`/accounts/${id}/reconcile?msg=saved`);
}
