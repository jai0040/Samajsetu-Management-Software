"use client";
import { useActionState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";
import { createMember, updateMember } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea, FileField } from "@/components/ui/fields";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";
import type { FormState } from "@/features/common";

export interface MemberFormValues {
  id?: string; family_id: string | null; first_name: string; middle_name: string | null; last_name: string; gender: string; date_of_birth: string | null;
  mobile: string | null; email: string | null; father_name: string | null; mother_name: string | null; blood_group: string | null; education: string | null;
  occupation: string | null; business_details: string | null; current_address: string | null; permanent_address: string | null; village: string | null;
  city: string | null; postal_code: string | null; status: string; notes: string | null;
}
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export function MemberForm({ member, families, defaultFamilyId }: { member?: MemberFormValues; families: { id: string; name: string; village_city: string | null }[]; defaultFamilyId?: string }) {
  const { t } = useI18n();
  const action = member?.id ? updateMember.bind(null, member.id) : createMember;
  const [s, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const fe = s.fieldErrors ?? {};
  const v = (k: keyof MemberFormValues) => (member?.[k] as string | null | undefined) ?? "";
  const m = t.members;
  return (
    <form action={formAction} noValidate className="space-y-6">
      {s.error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{s.error}</div>}

      <Card className="p-5"><h2 className="mb-4 font-semibold">{m.sectionPersonal}</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Input name="first_name" label={m.firstName} defaultValue={v("first_name")} error={fe.first_name} required maxLength={80} />
          <Input name="middle_name" label={m.middleName} defaultValue={v("middle_name")} error={fe.middle_name} maxLength={80} />
          <Input name="last_name" label={m.lastName} defaultValue={v("last_name")} error={fe.last_name} required maxLength={80} />
          <Select name="gender" label={m.gender} defaultValue={v("gender")} error={fe.gender} required>
            <option value="" disabled>—</option>
            {(["male", "female", "other"] as const).map((g) => <option key={g} value={g}>{t.gender[g]}</option>)}
          </Select>
          <Input name="date_of_birth" type="date" label={m.dob} defaultValue={v("date_of_birth")} error={fe.date_of_birth} max={new Date().toISOString().slice(0, 10)} />
          <Select name="blood_group" label={m.bloodGroup} defaultValue={v("blood_group")} error={fe.blood_group}>
            <option value="">—</option>{BLOOD.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
          <Input name="father_name" label={m.father} defaultValue={v("father_name")} maxLength={120} />
          <Input name="mother_name" label={m.mother} defaultValue={v("mother_name")} maxLength={120} />
          <Select name="family_id" label={m.family} defaultValue={member ? v("family_id") : defaultFamilyId ?? ""} error={fe.family_id}>
            <option value="">{m.noFamily}</option>
            {families.map((f) => <option key={f.id} value={f.id}>{f.name}{f.village_city ? ` — ${f.village_city}` : ""}</option>)}
          </Select>
          <Select name="status" label={m.status} defaultValue={member?.status ?? "active"}>
            {(["active", "inactive", "deceased", "migrated"] as const).map((x) => <option key={x} value={x}>{t.status[x]}</option>)}
          </Select>
          <FileField name="photo" label={m.photo} accept="image/jpeg,image/png,image/webp" error={fe.photo} />
        </div>
      </Card>

      <Card className="p-5"><h2 className="mb-4 font-semibold">{m.sectionContact}</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Input name="mobile" label={m.mobile} defaultValue={v("mobile")} error={fe.mobile} inputMode="tel" maxLength={16} />
          <Input name="email" type="email" label={m.email} defaultValue={v("email")} error={fe.email} maxLength={254} />
          <Input name="postal_code" label={m.postalCode} defaultValue={v("postal_code")} error={fe.postal_code} inputMode="numeric" maxLength={6} />
          <Input name="village" label={m.village} defaultValue={v("village")} maxLength={100} />
          <Input name="city" label={m.city} defaultValue={v("city")} maxLength={100} />
          <div className="sm:col-span-2 lg:col-span-3 grid gap-5 sm:grid-cols-2">
            <Textarea name="current_address" label={m.currentAddress} defaultValue={v("current_address")} maxLength={500} />
            <Textarea name="permanent_address" label={m.permanentAddress} defaultValue={v("permanent_address")} maxLength={500} />
          </div>
        </div>
      </Card>

      <Card className="p-5"><h2 className="mb-4 font-semibold">{m.sectionWork}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input name="education" label={m.education} defaultValue={v("education")} maxLength={150} />
          <Input name="occupation" label={m.occupation} defaultValue={v("occupation")} maxLength={150} />
          <div className="sm:col-span-2"><Textarea name="business_details" label={m.business} defaultValue={v("business_details")} maxLength={500} /></div>
          <div className="sm:col-span-2"><Textarea name="notes" label={m.notes} defaultValue={v("notes")} maxLength={2000} /></div>
        </div>
      </Card>

      <div className="flex justify-end gap-3">
        <Link href={member?.id ? `/members/${member.id}` : "/members"} className="inline-flex h-11 items-center rounded-lg border border-surface-line bg-white px-4 text-sm font-semibold hover:bg-surface-muted">{t.common.cancel}</Link>
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{t.common.save}</Button>
      </div>
    </form>
  );
}
