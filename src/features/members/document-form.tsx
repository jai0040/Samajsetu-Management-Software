"use client";
import { useActionState, useEffect, useRef } from "react";
import { AlertCircle, Loader2, Upload } from "lucide-react";
import { uploadDocument } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FileField } from "@/components/ui/fields";
import { useI18n } from "@/lib/i18n/client";
import type { FormState } from "@/features/common";

export function DocumentForm({ memberId }: { memberId: string }) {
  const { t } = useI18n();
  const [s, action, pending] = useActionState<FormState, FormData>(uploadDocument.bind(null, memberId), {});
  const ref = useRef<HTMLFormElement>(null); const prev = useRef(pending);
  useEffect(() => { if (prev.current && !pending && !s.error) ref.current?.reset(); prev.current = pending; }, [pending, s.error]);
  return (
    <form ref={ref} action={action} className="space-y-4 border-t border-surface-line p-5">
      {s.error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{s.error}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="title" label={t.documents.docTitle} error={s.fieldErrors?.title} maxLength={150} required />
        <FileField name="file" label={t.documents.file} accept="image/jpeg,image/png,image/webp,application/pdf" error={s.fieldErrors?.file} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{t.documents.add}</Button>
    </form>
  );
}
