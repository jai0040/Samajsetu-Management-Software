import { notFound } from "next/navigation";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { formatINR } from "@/lib/utils";
import { formatDay } from "@/lib/datetime";
import { FINANCE_ROLES } from "@/features/common";
import { PrintButton } from "@/features/finance/print-button";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole([...FINANCE_ROLES]);
  const { id } = await params; const { t, locale } = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: r }, { data: s }] = await Promise.all([
    supabase.from("transaction_list").select("*").eq("id", id).eq("type", "income").maybeSingle(),
    supabase.from("app_settings").select("samaj_name, samaj_name_gu, address, phone, receipt_footer").single(),
  ]);
  if (!r) notFound();
  const cancelled = r.status === "cancelled";
  const org = locale === "gu" ? s?.samaj_name_gu : s?.samaj_name;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex justify-between print:hidden"><Link href={`/transactions/${id}`} className="inline-flex h-11 items-center text-sm font-semibold text-brand-700 hover:underline">← {t.actions.back}</Link><PrintButton /></div>
      <article className="relative rounded-xl border-2 border-ink/80 bg-white p-8 print:border-black print:shadow-none">
        {cancelled && <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center text-7xl font-black uppercase tracking-widest text-red-600/20 -rotate-12">{t.txn.states.cancelled}</div>}
        <header className="border-b border-ink/30 pb-4 text-center"><h1 className="text-2xl font-bold">{org}</h1>{s?.address && <p className="text-sm text-ink-soft">{s.address}</p>}{s?.phone && <p className="text-sm text-ink-soft">{s.phone}</p>}
          <p className="mt-2 text-lg font-semibold uppercase tracking-wide">{t.txn.receipt}</p></header>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <div><dt className="text-xs text-ink-soft">{t.txn.receiptNo}</dt><dd className="font-semibold">{r.receipt_no}</dd></div>
          <div className="text-right"><dt className="text-xs text-ink-soft">{t.txn.date}</dt><dd className="font-semibold">{formatDay(r.txn_date + "T00:00:00+05:30", locale)}</dd></div>
          <div className="col-span-2"><dt className="text-xs text-ink-soft">{t.txn.receivedFrom}</dt><dd className="text-base font-semibold">{r.member_display ?? r.payer_name}</dd></div>
          <div><dt className="text-xs text-ink-soft">{t.txn.towards}</dt><dd>{locale === "gu" && r.category_name_gu ? r.category_name_gu : r.category_name}{r.meeting_title ? ` — ${r.meeting_title}` : ""}</dd></div>
          <div className="text-right"><dt className="text-xs text-ink-soft">{t.txn.method}</dt><dd>{t.txn.methods[r.payment_method as keyof typeof t.txn.methods]}{r.reference_number ? ` · ${r.reference_number}` : ""}{r.cheque_number ? ` · #${r.cheque_number}` : ""}</dd></div>
        </dl>
        <div className="mt-6 flex items-center justify-between rounded-lg border border-ink/30 bg-surface-muted p-4"><span className="text-sm font-medium">{t.txn.rupeesReceived}</span><span className="text-3xl font-bold">{formatINR(Number(r.amount), locale)}</span></div>
        {r.payment_method === "cheque" && r.cheque_status !== "cleared" && <p className="mt-2 text-xs text-ink-soft">{t.txn.chequeStates[r.cheque_status as keyof typeof t.txn.chequeStates]} — {t.txn.notCounted}</p>}
        <footer className="mt-12 flex items-end justify-between text-xs text-ink-soft"><span>{s?.receipt_footer}</span><span className="border-t border-ink/50 px-6 pt-1">{t.txn.signature}</span></footer>
      </article>
    </div>
  );
}
