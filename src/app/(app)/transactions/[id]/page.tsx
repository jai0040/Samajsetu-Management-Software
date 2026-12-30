import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, XCircle, Printer, FileText, ArrowRight, Info } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { signedUrlMap, FINANCE_BUCKET } from "@/lib/storage";
import { formatINR } from "@/lib/utils";
import { formatDay, formatDateTime } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { setChequeStatus, decideApproval } from "@/features/finance/actions";
import { CancelDialog, AttachmentForm } from "@/features/finance/txn-dialogs";
import { PageHeader, LinkButton } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Flash } from "@/components/ui/flash";
import { Button } from "@/components/ui/button";

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div><dt className="text-xs text-ink-soft">{label}</dt><dd className="text-sm">{children || "—"}</dd></div>;

export default async function TransactionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const profile = await requireRole([...FINANCE_ROLES]);
  const { id } = await params; const sp = await searchParams; const { t, locale } = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: r } = await supabase.from("transaction_list").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const [{ data: atts }, { data: staff }] = await Promise.all([
    supabase.from("transaction_attachments").select("id, file_name, storage_path, size_bytes, created_at").eq("transaction_id", id).order("created_at"),
    supabase.from("staff_directory").select("id, full_name").in("id", [r.created_by, r.cancelled_by, r.approved_by].filter(Boolean)),
  ]);
  const urls = await signedUrlMap(supabase, (atts ?? []).map((a) => a.storage_path), 3600, FINANCE_BUCKET);
  const who = (uid: string | null) => (staff ?? []).find((s) => s.id === uid)?.full_name ?? "—";
  const cancelled = r.status === "cancelled"; const isAdmin = profile.role === "super_admin";
  const typ = r.type as keyof typeof t.txn.types; const catName = locale === "gu" && r.category_name_gu ? r.category_name_gu : r.category_name;
  const sign = r.type === "income" ? "+" : r.type === "expense" ? "−" : r.type === "adjustment" ? (r.adjustment_sign === 1 ? "+" : "−") : "";
  const pendingCheque = !cancelled && r.payment_method === "cheque" && r.cheque_status === "pending";
  const pendingApproval = !cancelled && r.approval_status === "pending";

  return (
    <div className="space-y-5">
      <PageHeader title={`${t.txn.types[typ]} · ${r.txn_code}`} subtitle={r.receipt_no ?? undefined} actions={<>
        {r.type === "income" && !cancelled && <LinkButton variant="secondary" href={`/transactions/${id}/receipt`}><Printer className="h-4 w-4" />{t.txn.viewReceipt}</LinkButton>}
        {!cancelled && <CancelDialog id={id} />}
      </>} />
      <Flash t={t} msg={sp.msg} err={sp.err} />
      {cancelled && <div role="status" className="flex items-start gap-2 rounded-lg border border-stone-300 bg-stone-100 p-3 text-sm"><XCircle className="mt-0.5 h-4 w-4 shrink-0" /><div><b>{t.txn.states.cancelled}</b> · {formatDateTime(r.cancelled_at, locale)} · {who(r.cancelled_by)}<br />{r.cancel_reason}</div></div>}
      {!cancelled && <p className="flex items-start gap-2 text-xs text-ink-soft"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t.txn.immutableNote}</p>}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-4 p-5 lg:col-span-1">
          <p className={`text-3xl font-bold ${cancelled ? "line-through opacity-60" : ""}`}>{sign}{formatINR(Number(r.amount), locale)}</p>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={cancelled ? "gray" : "green"}>{t.txn.states[r.status as keyof typeof t.txn.states]}</Badge>
            <Badge tone={r.is_effective ? "green" : "gray"}>{r.is_effective ? t.txn.counted : t.txn.notCounted}</Badge>
            {r.approval_status !== "not_required" && <Badge tone={r.approval_status === "approved" ? "green" : r.approval_status === "rejected" ? "red" : "brand"}>{t.txn.approvals[r.approval_status as keyof typeof t.txn.approvals]}</Badge>}
            {r.payment_method === "cheque" && <Badge tone={r.cheque_status === "cleared" ? "green" : r.cheque_status === "bounced" ? "red" : "brand"}>{t.txn.chequeStates[r.cheque_status as keyof typeof t.txn.chequeStates]}</Badge>}
          </div>
          {pendingCheque && <div className="flex flex-wrap gap-2">
            <form action={setChequeStatus.bind(null, id, "cleared", "")}><Button type="submit"><CheckCircle2 className="h-4 w-4" />{t.txn.markCleared}</Button></form>
            <form action={setChequeStatus.bind(null, id, "bounced", "")}><Button type="submit" variant="secondary"><XCircle className="h-4 w-4" />{t.txn.markBounced}</Button></form>
          </div>}
          {pendingApproval && (isAdmin ? <div className="flex flex-wrap gap-2">
            <form action={decideApproval.bind(null, id, "approved")}><Button type="submit"><CheckCircle2 className="h-4 w-4" />{t.txn.approve}</Button></form>
            <form action={decideApproval.bind(null, id, "rejected")}><Button type="submit" variant="secondary"><XCircle className="h-4 w-4" />{t.txn.reject}</Button></form>
          </div> : <p className="text-xs text-ink-soft">{t.feedback.pendingApproval}</p>)}
        </Card>

        <Card className="p-5 lg:col-span-2"><dl className="grid gap-4 sm:grid-cols-2">
          <Row label={t.txn.date}>{formatDay(r.txn_date + "T00:00:00+05:30", locale)}</Row>
          <Row label={t.txn.method}>{t.txn.methods[r.payment_method as keyof typeof t.txn.methods]}</Row>
          {r.type === "transfer"
            ? <div className="sm:col-span-2"><dt className="text-xs text-ink-soft">{t.accounts.from} → {t.accounts.to}</dt><dd className="flex items-center gap-2 text-sm font-medium">{r.account_name}<ArrowRight className="h-4 w-4" />{r.to_account_name}</dd></div>
            : <Row label={t.txn.account}>{r.account_name}</Row>}
          {catName && <Row label={t.txn.category}>{catName}</Row>}
          {r.type === "income" && <Row label={t.txn.payer}>{r.member_display ?? r.payer_name}</Row>}
          {r.type === "expense" && <Row label={t.txn.payee}>{r.payee_name}</Row>}
          {r.reference_number && <Row label={t.txn.reference}>{r.reference_number}</Row>}
          {r.payment_method === "cheque" && <><Row label={t.txn.chequeNumber}>{r.cheque_number}</Row><Row label={t.txn.chequeDate}>{formatDay(r.cheque_date + "T00:00:00+05:30", locale)}</Row></>}
          {r.meeting_id && <Row label={t.txn.meeting}>{profile.role === "super_admin" ? <Link className="text-brand-700 hover:underline" href={`/meetings/${r.meeting_id}`}>{r.meeting_title}</Link> : r.meeting_title}</Row>}
          <Row label={t.txn.createdAt}>{formatDateTime(r.created_at, locale)} · {who(r.created_by)}</Row>
          {r.approved_by && <Row label={t.txn.approval}>{who(r.approved_by)} · {formatDateTime(r.approved_at, locale)}</Row>}
          {r.notes && <div className="sm:col-span-2"><Row label={t.txn.notes}><span className="whitespace-pre-line">{r.notes}</span></Row></div>}
        </dl></Card>
      </div>

      <Card>
        <CardHeader title={t.txn.attachments} />
        {!atts?.length ? <EmptyState icon={<FileText className="h-5 w-5" />} title={t.txn.noAttachments} /> : (
          <ul className="divide-y divide-surface-line">{atts.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-5 py-3"><FileText className="h-5 w-5 shrink-0 text-brand-600" />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{a.file_name}</p><p className="text-xs text-ink-soft">{(a.size_bytes / 1024).toFixed(0)} KB · {formatDay(a.created_at, locale)}</p></div>
              {urls.get(a.storage_path) && <a href={urls.get(a.storage_path)} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-brand-700 hover:underline">{t.documents.download}</a>}</li>))}</ul>)}
        <AttachmentForm txnId={id} />
      </Card>
    </div>
  );
}
