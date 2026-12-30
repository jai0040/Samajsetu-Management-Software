"use client";
import { useActionState, useRef } from "react";
import { Loader2, Upload, XCircle } from "lucide-react";
import { cancelTransaction, uploadAttachment } from "./actions";
import { Button } from "@/components/ui/button";
import { Textarea, FileField } from "@/components/ui/fields";
import { useI18n } from "@/lib/i18n/client";
import type { FormState } from "@/features/common";

export function CancelDialog({ id }: { id: string }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [s, action, pending] = useActionState<FormState, FormData>(cancelTransaction.bind(null, id), {});
  return (
    <>
      <Button variant="secondary" onClick={() => ref.current?.showModal()}><XCircle className="h-4 w-4" />{t.txn.cancel}</Button>
      <dialog ref={ref} className="w-[90vw] max-w-md rounded-xl2 p-0 shadow-xl backdrop:bg-black/40">
        <form action={action} className="space-y-4 p-6">
          <h2 className="text-lg font-semibold">{t.txn.cancelTitle}</h2>
          <p className="text-sm text-ink-soft">{t.txn.cancelBody}</p>
          {s.error && <p role="alert" className="text-sm text-red-600">{s.error}</p>}
          <Textarea name="reason" label={t.txn.cancelReason} required maxLength={300} error={s.fieldErrors?.reason} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => ref.current?.close()}>{t.common.cancel}</Button>
            <Button type="submit" variant="danger" disabled={pending}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.actions.confirm}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function AttachmentForm({ txnId }: { txnId: string }) {
  const { t } = useI18n();
  const [s, action, pending] = useActionState<FormState, FormData>(uploadAttachment.bind(null, txnId), {});
  return (
    <form action={action} className="space-y-3 border-t border-surface-line p-5">
      {s.error && <p role="alert" className="text-sm text-red-600">{s.error}</p>}
      <FileField name="file" label={t.txn.attachmentFile} accept="image/jpeg,image/png,image/webp,application/pdf" error={s.fieldErrors?.file} />
      <Button type="submit" disabled={pending}>{pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{t.txn.uploadAttachment}</Button>
    </form>
  );
}
