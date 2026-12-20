"use client";
import { useActionState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";
import { createFamily, updateFamily } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea, FileField } from "@/components/ui/fields";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";
import type { FormState } from "@/features/common";

interface Props {
  family?: { id: string; name: string; address: string | null; village_city: string | null; contact_number: string | null; notes: string | null; head_member_id: string | null };
  candidates?: { id: string; name: string }[];
}
export function FamilyForm({ family, candidates = [] }: Props) {
  const { t } = useI18n();
  const action = family ? updateFamily.bind(null, family.id) : createFamily;
  const [s, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const fe = s.fieldErrors ?? {};
  return (
    <form action={formAction} noValidate className="space-y-5">
      {s.error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{s.error}</div>}
      <Card className="grid gap-5 p-5 sm:grid-cols-2">
        <Input name="name" label={t.families.name} defaultValue={family?.name} error={fe.name} required maxLength={150} />
        <Input name="contact_number" label={t.families.contact} defaultValue={family?.contact_number ?? ""} error={fe.contact_number} inputMode="tel" maxLength={20} />
        <Input name="village_city" label={t.families.village} defaultValue={family?.village_city ?? ""} error={fe.village_city} maxLength={100} />
        {family ? (
          <Select name="head_member_id" label={t.families.head} defaultValue={family.head_member_id ?? ""} error={fe.head_member_id}>
            <option value="">{t.families.noHead}</option>
            {candidates.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        ) : <p className="self-end pb-2 text-xs text-ink-soft">{t.families.headHint}</p>}
        <div className="sm:col-span-2"><Textarea name="address" label={t.families.address} defaultValue={family?.address ?? ""} error={fe.address} maxLength={500} /></div>
        <div className="sm:col-span-2"><Textarea name="notes" label={t.families.notes} defaultValue={family?.notes ?? ""} error={fe.notes} maxLength={1000} /></div>
        <div className="sm:col-span-2"><FileField name="photo" label={t.families.photo} accept="image/jpeg,image/png,image/webp" error={fe.photo} /></div>
      </Card>
      <div className="flex justify-end gap-3">
        <Link href={family ? `/families/${family.id}` : "/families"} className="inline-flex h-11 items-center rounded-lg border border-surface-line bg-white px-4 text-sm font-semibold hover:bg-surface-muted">{t.common.cancel}</Link>
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.common.save}</Button>
      </div>
    </form>
  );
}
