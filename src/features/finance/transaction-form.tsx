"use client";
import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";
import { createTransaction } from "./actions";
import { MemberPicker } from "@/features/members/member-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/fields";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";
import { formatINR } from "@/lib/utils";
import type { FormState } from "@/features/common";

export interface AccountOpt { id: string; name: string; type: "cash" | "bank"; balance: number }
export interface CategoryOpt { id: string; name: string; name_gu: string | null }
const METHODS = ["cash", "bank_transfer", "upi", "cheque", "other"] as const;

export function TransactionForm({ type, accounts, categories, today, defaultMeeting }: { type: "income" | "expense"; accounts: AccountOpt[]; categories: CategoryOpt[]; today: string; defaultMeeting?: { id: string; label: string; code: string } }) {
  const { t, locale } = useI18n();
  const [s, action, pending] = useActionState<FormState, FormData>(createTransaction.bind(null, type), {});
  const [method, setMethod] = useState<(typeof METHODS)[number]>("cash");
  const [key, setKey] = useState("");
  useEffect(() => setKey(crypto.randomUUID()), []);       // one key per form load => double-submit protection
  const fe = s.fieldErrors ?? {};
  const eligible = useMemo(() => accounts.filter((a) => method === "cash" ? a.type === "cash" : method === "other" ? true : a.type === "bank"), [accounts, method]);
  const isIncome = type === "income";
  return (
    <form action={action} noValidate className="space-y-5">
      <input type="hidden" name="idempotency_key" value={key} />
      {s.error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4 shrink-0" />{s.error}</div>}
      <Card className="grid gap-5 p-5 sm:grid-cols-2">
        <Input name="txn_date" type="date" label={t.txn.date} defaultValue={today} max={today} error={fe.txn_date} required />
        <Input name="amount" label={t.txn.amount} inputMode="decimal" placeholder="0.00" error={fe.amount} required autoComplete="off" />
        <Select name="category_id" label={t.txn.category} defaultValue="" error={fe.category_id} required>
          <option value="" disabled>{t.txn.choose}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{locale === "gu" && c.name_gu ? c.name_gu : c.name}</option>)}
        </Select>
        <Select name="payment_method" label={t.txn.method} value={method} onChange={(e) => setMethod(e.target.value as (typeof METHODS)[number])} error={fe.payment_method}>
          {METHODS.map((m) => <option key={m} value={m}>{t.txn.methods[m]}</option>)}
        </Select>
        <Select key={method} name="account_id" label={t.txn.account} defaultValue={eligible.length === 1 ? eligible[0].id : ""} error={fe.account_id} required>
          <option value="" disabled>{t.txn.choose}</option>
          {eligible.map((a) => <option key={a.id} value={a.id}>{a.name} — {formatINR(a.balance, locale)}</option>)}
        </Select>
        {isIncome ? (<>
          <MemberPicker name="member_id" label={t.txn.payer} />
          <Input name="payer_name" label={t.txn.payerName} error={fe.payer_name} maxLength={150} />
        </>) : <div className="sm:col-span-2"><Input name="payee_name" label={t.txn.payee} error={fe.payee_name} maxLength={150} required /></div>}
        {method === "cheque" && (<>
          <Input name="cheque_number" label={t.txn.chequeNumber} error={fe.cheque_number} maxLength={20} required />
          <Input name="cheque_date" type="date" label={t.txn.chequeDate} error={fe.cheque_date} required />
        </>)}
        <Input name="reference_number" label={t.txn.reference} maxLength={60} error={fe.reference_number} />
        <MemberPicker name="meeting_id" endpoint="/api/meetings/search" label={t.txn.meeting} placeholder={t.meetings.searchPlaceholder} initial={defaultMeeting ? { id: defaultMeeting.id, name: defaultMeeting.label, code: defaultMeeting.code } : undefined} />
        <div className="sm:col-span-2"><Textarea name="notes" label={t.txn.notes} maxLength={500} error={fe.notes} /></div>
      </Card>
      <div className="flex justify-end gap-3">
        <Link href={isIncome ? "/income" : "/expenses"} className="inline-flex h-11 items-center rounded-lg border border-surface-line bg-white px-4 text-sm font-semibold hover:bg-surface-muted">{t.common.cancel}</Link>
        <Button type="submit" disabled={pending || !key}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.common.save}</Button>
      </div>
    </form>
  );
}
