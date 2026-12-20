"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, UserPlus, Users } from "lucide-react";
import { addAttendee, addFamilyAttendees } from "./actions";
import { MemberPicker } from "@/features/members/member-picker";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";
import type { FormState } from "@/features/common";

function useResetOnSuccess(pending: boolean, s: FormState) {
  const ref = useRef<HTMLFormElement>(null); const prev = useRef(pending); const [key, setKey] = useState(0);
  useEffect(() => { if (prev.current && !pending && !s.error) { ref.current?.reset(); setKey((k) => k + 1); } prev.current = pending; }, [pending, s.error]);
  return { ref, key };
}

export function AddAttendeeForms({ meetingId }: { meetingId: string }) {
  const { t } = useI18n();
  const [s1, a1, p1] = useActionState<FormState, FormData>(addAttendee.bind(null, meetingId), {});
  const [s2, a2, p2] = useActionState<FormState, FormData>(addFamilyAttendees.bind(null, meetingId), {});
  const r1 = useResetOnSuccess(p1, s1); const r2 = useResetOnSuccess(p2, s2);
  const added = s2.fieldErrors?._added;
  const Err = ({ s }: { s: FormState }) => s.error ? <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{s.error}</div> : null;
  return (
    <div className="grid gap-5 border-b border-surface-line p-5 lg:grid-cols-2">
      <form key={r1.key} ref={r1.ref} action={a1} className="space-y-3">
        <Err s={s1} />
        <MemberPicker name="member_id" label={t.roster.memberLabel} />
        <Button type="submit" disabled={p1}>{p1 ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}{t.roster.add}</Button>
      </form>
      <form key={r2.key} ref={r2.ref} action={a2} className="space-y-3">
        <Err s={s2} />
        {added !== undefined && !s2.error && <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" />{t.roster.added}: {added}</div>}
        <MemberPicker name="family_id" endpoint="/api/families/search" placeholder={t.families.searchPlaceholder} label={t.roster.familyLabel} />
        <Button type="submit" variant="secondary" disabled={p2}>{p2 ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}{t.roster.addFamily}</Button>
      </form>
    </div>
  );
}
