"use client";
import { useActionState, useEffect, useRef } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { addRelationship } from "./actions";
import { MemberPicker } from "./member-picker";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/fields";
import { useI18n } from "@/lib/i18n/client";
import { RELATION_CHOICES } from "@/lib/people";
import type { FormState } from "@/features/common";

export function RelationshipForm({ memberId }: { memberId: string }) {
  const { t } = useI18n();
  const [s, action, pending] = useActionState<FormState, FormData>(addRelationship.bind(null, memberId), {});
  const ref = useRef<HTMLFormElement>(null);
  const prev = useRef(pending);
  useEffect(() => { if (prev.current && !pending && !s.error) ref.current?.reset(); prev.current = pending; }, [pending, s.error]);
  return (
    <form ref={ref} action={action} className="space-y-4 border-t border-surface-line p-5">
      {s.error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{s.error}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <MemberPicker exclude={memberId} label={t.relations.relatedMember} />
        <Select name="choice" label={t.relations.relationLabel} defaultValue="father">
          {RELATION_CHOICES.map((c) => <option key={c} value={c}>{t.relation[c]}</option>)}
        </Select>
      </div>
      <p className="text-xs text-ink-soft">{t.relations.sameFamilyNote}</p>
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.relations.add}</Button>
    </form>
  );
}
