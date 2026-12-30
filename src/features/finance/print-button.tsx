"use client";
import { Printer } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
export function PrintButton() {
  const { t } = useI18n();
  return <button type="button" onClick={() => window.print()} className="print:hidden inline-flex h-11 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"><Printer className="h-4 w-4" />{t.txn.printReceipt}</button>;
}
