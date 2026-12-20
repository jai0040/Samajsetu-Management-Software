"use client";
import { useActionState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";
import { createMeeting, updateMeeting } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/fields";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";
import type { FormState } from "@/features/common";

export interface MeetingFormValues { id?: string; title: string; starts_at: string; ends_at: string; venue: string | null; description: string | null; agenda: string | null; decisions: string | null; status: string }

export function MeetingForm({ meeting }: { meeting?: MeetingFormValues }) {
  const { t } = useI18n();
  const [s, action, pending] = useActionState<FormState, FormData>(meeting?.id ? updateMeeting.bind(null, meeting.id) : createMeeting, {});
  const fe = s.fieldErrors ?? {}; const m = t.meetings;
  return (
    <form action={action} noValidate className="space-y-5">
      {s.error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{s.error}</div>}
      <Card className="grid gap-5 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2"><Input name="title" label={m.name} defaultValue={meeting?.title} error={fe.title} required maxLength={150} /></div>
        <Input name="starts_at" type="datetime-local" label={m.date} defaultValue={meeting?.starts_at} error={fe.starts_at} required />
        <Input name="ends_at" type="datetime-local" label={m.endsAt} defaultValue={meeting?.ends_at} error={fe.ends_at} />
        <p className="-mt-2 text-xs text-ink-soft sm:col-span-2">{m.timeHint}</p>
        <Input name="venue" label={m.venue} defaultValue={meeting?.venue ?? ""} maxLength={200} />
        <Select name="status" label={m.status} defaultValue={meeting?.status ?? "scheduled"} error={fe.status}>
          {(["scheduled", "completed", "cancelled"] as const).map((x) => <option key={x} value={x}>{t.meetingStatus[x]}</option>)}
        </Select>
        <div className="sm:col-span-2"><Textarea name="description" label={m.description} defaultValue={meeting?.description ?? ""} maxLength={2000} /></div>
        <div className="sm:col-span-2"><Textarea name="agenda" label={m.agenda} rows={5} defaultValue={meeting?.agenda ?? ""} maxLength={5000} /></div>
        <div className="sm:col-span-2"><Textarea name="decisions" label={m.decisions} rows={5} defaultValue={meeting?.decisions ?? ""} maxLength={5000} /></div>
      </Card>
      <div className="flex justify-end gap-3">
        <Link href={meeting?.id ? `/meetings/${meeting.id}` : "/meetings"} className="inline-flex h-11 items-center rounded-lg border border-surface-line bg-white px-4 text-sm font-semibold hover:bg-surface-muted">{t.common.cancel}</Link>
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.common.save}</Button>
      </div>
    </form>
  );
}
