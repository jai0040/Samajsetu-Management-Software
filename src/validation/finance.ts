import { z } from "zod";
import type { Dictionary } from "@/locales/en";
import { normalizeAmount } from "@/lib/money";
import { istToday } from "@/lib/datetime";

const text = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const uuidOpt = z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || z.string().uuid().safeParse(v).success, "invalid");
export const METHODS = ["cash", "bank_transfer", "upi", "cheque", "other"] as const;

const amount = (t: Dictionary) => z.string().transform((v, ctx) => { const a = normalizeAmount(v); if (!a) ctx.addIssue({ code: "custom", message: t.txn.errAmount }); return a ?? ""; });
const date = (t: Dictionary) => z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && v <= istToday(), t.txn.errDate);

/** Income / expense entry. Cross-field rules mirror the database guard (which remains the authority). */
export const transactionSchema = (t: Dictionary, type: "income" | "expense") =>
  z.object({
    txn_date: date(t), amount: amount(t),
    category_id: z.string().uuid(t.txn.errCategory), account_id: z.string().uuid(t.txn.errAccount),
    payment_method: z.enum(METHODS, { message: t.txn.errMethod }),
    member_id: uuidOpt, payer_name: text(150), payee_name: text(150),
    reference_number: text(60),
    cheque_number: z.string().trim().max(20).optional().transform((v) => (v ? v : null)),
    cheque_date: z.string().optional().transform((v) => (v ? v : null)),
    meeting_id: uuidOpt, notes: text(500),
    idempotency_key: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  }).superRefine((v, ctx) => {
    if (v.payment_method === "cheque") {
      if (!v.cheque_number || !/^[A-Za-z0-9]{1,20}$/.test(v.cheque_number)) ctx.addIssue({ code: "custom", path: ["cheque_number"], message: t.txn.errCheque });
      if (!v.cheque_date || !/^\d{4}-\d{2}-\d{2}$/.test(v.cheque_date) || Number.isNaN(Date.parse(v.cheque_date))) ctx.addIssue({ code: "custom", path: ["cheque_date"], message: t.txn.errCheque });
    }
    if (type === "income" && !v.member_id && !v.payer_name) ctx.addIssue({ code: "custom", path: ["payer_name"], message: t.txn.errPayer });
    if (type === "expense" && !v.payee_name) ctx.addIssue({ code: "custom", path: ["payee_name"], message: t.txn.errPayee });
  });

export const transferSchema = (t: Dictionary) =>
  z.object({ txn_date: date(t), amount: amount(t), from_account: z.string().uuid(t.txn.errAccount), to_account: z.string().uuid(t.txn.errAccount), notes: text(500), idempotency_key: z.string().uuid().optional().or(z.literal("").transform(() => undefined)) })
    .refine((v) => v.from_account !== v.to_account, { path: ["to_account"], message: t.accounts.errSameAccount });

export const accountSchema = (t: Dictionary) =>
  z.object({
    name: z.string().trim().min(2, t.accounts.errName).max(100, t.accounts.errName),
    type: z.enum(["cash", "bank"]),
    bank_name: text(100),
    account_last4: z.string().trim().optional().transform((v) => (v ? v : null)).refine((v) => v === null || /^\d{4}$/.test(v), t.accounts.errLast4),
    opening_balance: z.string().optional().transform((v, ctx) => { if (!v || !v.trim()) return "0.00"; if (/^[0₹,.\s]*$/.test(v)) return "0.00"; const a = normalizeAmount(v); if (!a) ctx.addIssue({ code: "custom", message: t.txn.errAmount }); return a ?? "0.00"; }),
    opening_date: z.string().optional().transform((v) => v || istToday()).refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= istToday(), t.txn.errDate),
    notes: text(500),
  }).superRefine((v, ctx) => { if (v.type === "bank" && !v.bank_name) ctx.addIssue({ code: "custom", path: ["bank_name"], message: t.accounts.errBankName }); });

export const reconcileSchema = (t: Dictionary) =>
  z.object({ as_of_date: date(t), statement_balance: z.string().transform((v, ctx) => { const c = v.replace(/[₹,\s]/g, ""); if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(c)) { ctx.addIssue({ code: "custom", message: t.txn.errAmount }); return "0"; } return Number(c).toFixed(2); }), notes: text(500), post_adjustment: z.string().optional() });

export const reasonSchema = (t: Dictionary) => z.object({ reason: z.string().trim().min(3, t.txn.errReason).max(300, t.txn.errReason) });
