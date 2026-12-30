"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";
import { createAccount, updateAccount, createTransfer, reconcileAccount } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/fields";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";
import { formatINR } from "@/lib/utils";
import type { FormState } from "@/features/common";

const Err = ({ s }: { s: FormState }) => s.error ? <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4 shrink-0" />{s.error}</div> : null;

export function AccountForm({ account, today }: { account?: { id: string; name: string; type: "cash" | "bank"; bank_name: string | null; account_last4: string | null; opening_balance: number; opening_date: string; notes: string | null }; today: string }) {
  const { t } = useI18n();
  const [s, action, pending] = useActionState<FormState, FormData>(account ? updateAccount.bind(null, account.id) : createAccount, {});
  const [type, setType] = useState<"cash" | "bank">(account?.type ?? "cash");
  const fe = s.fieldErrors ?? {}; const a = t.accounts;
  return (
    <form action={action} noValidate className="space-y-5">
      <Err s={s} />
      <Card className="grid gap-5 p-5 sm:grid-cols-2">
        <Input name="name" label={a.name} defaultValue={account?.name} error={fe.name} required maxLength={100} />
        <Select name="type" label={a.type} value={type} onChange={(e) => setType(e.target.value as "cash" | "bank")} error={fe.type}><option value="cash">{a.cash}</option><option value="bank">{a.bank}</option></Select>
        {type === "bank" && (<>
          <Input name="bank_name" label={a.bankName} defaultValue={account?.bank_name ?? ""} error={fe.bank_name} maxLength={100} required />
          <Input name="account_last4" label={a.last4} defaultValue={account?.account_last4 ?? ""} error={fe.account_last4} inputMode="numeric" maxLength={4} />
        </>)}
        <Input name="opening_balance" label={a.opening} defaultValue={account ? String(account.opening_balance) : "0"} inputMode="decimal" error={fe.opening_balance} />
        <Input name="opening_date" type="date" label={a.openingDate} defaultValue={account?.opening_date ?? today} max={today} error={fe.opening_date} />
        <p className="text-xs text-ink-soft sm:col-span-2">{a.openingNote}</p>
        <div className="sm:col-span-2"><Textarea name="notes" label={t.txn.notes} defaultValue={account?.notes ?? ""} maxLength={500} /></div>
      </Card>
      <div className="flex justify-end gap-3">
        <Link href={account ? `/accounts/${account.id}` : "/accounts"} className="inline-flex h-11 items-center rounded-lg border border-surface-line bg-white px-4 text-sm font-semibold hover:bg-surface-muted">{t.common.cancel}</Link>
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.common.save}</Button>
      </div>
    </form>
  );
}

export function TransferForm({ accounts, today }: { accounts: { id: string; name: string; balance: number }[]; today: string }) {
  const { t, locale } = useI18n();
  const [s, action, pending] = useActionState<FormState, FormData>(createTransfer, {});
  const [key, setKey] = useState(""); useEffect(() => setKey(crypto.randomUUID()), []);
  const fe = s.fieldErrors ?? {};
  const opts = accounts.map((a) => <option key={a.id} value={a.id}>{a.name} — {formatINR(a.balance, locale)}</option>);
  return (
    <form action={action} noValidate className="space-y-5">
      <input type="hidden" name="idempotency_key" value={key} />
      <Err s={s} />
      <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-800">{t.accounts.transferHint}</p>
      <Card className="grid gap-5 p-5 sm:grid-cols-2">
        <Select name="from_account" label={t.accounts.from} defaultValue="" error={fe.from_account} required><option value="" disabled>{t.txn.choose}</option>{opts}</Select>
        <Select name="to_account" label={t.accounts.to} defaultValue="" error={fe.to_account} required><option value="" disabled>{t.txn.choose}</option>{opts}</Select>
        <Input name="amount" label={t.txn.amount} inputMode="decimal" placeholder="0.00" error={fe.amount} required autoComplete="off" />
        <Input name="txn_date" type="date" label={t.txn.date} defaultValue={today} max={today} error={fe.txn_date} required />
        <div className="sm:col-span-2"><Textarea name="notes" label={t.txn.notes} maxLength={500} /></div>
      </Card>
      <div className="flex justify-end gap-3">
        <Link href="/accounts" className="inline-flex h-11 items-center rounded-lg border border-surface-line bg-white px-4 text-sm font-semibold hover:bg-surface-muted">{t.common.cancel}</Link>
        <Button type="submit" disabled={pending || !key}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.common.save}</Button>
      </div>
    </form>
  );
}

export function ReconcileForm({ accountId, today, canAdjust }: { accountId: string; today: string; canAdjust: boolean }) {
  const { t } = useI18n();
  const [s, action, pending] = useActionState<FormState, FormData>(reconcileAccount.bind(null, accountId), {});
  const fe = s.fieldErrors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <Err s={s} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="as_of_date" type="date" label={t.accounts.asOf} defaultValue={today} max={today} error={fe.as_of_date} required />
        <Input name="statement_balance" label={t.accounts.statementBalance} inputMode="decimal" error={fe.statement_balance} required autoComplete="off" />
      </div>
      <Textarea name="notes" label={t.txn.notes} maxLength={500} />
      {canAdjust && <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="post_adjustment" className="mt-1 h-4 w-4" />{t.accounts.postAdjustment}</label>}
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.accounts.reconcile}</Button>
    </form>
  );
}
