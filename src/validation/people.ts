import { z } from "zod";
import type { Dictionary } from "@/locales/en";

const text = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

/** Normalises +91 / 0 prefixes and spaces/dashes, returns 10 digits or the raw digits for validation. */
export function normalizeMobile(v: string) {
  let d = v.replace(/[\s\-()]/g, "");
  if (d.startsWith("+91")) d = d.slice(3); else if (d.startsWith("0091")) d = d.slice(4); else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  return d;
}

export const familySchema = (t: Dictionary) =>
  z.object({
    name: z.string().trim().min(2, t.families.errName).max(150, t.families.errName),
    address: text(500), village_city: text(100), notes: text(1000),
    contact_number: z.string().trim().max(20).optional().transform((v) => (v ? v : null))
      .refine((v) => v === null || /^[0-9+\-\s]{7,15}$/.test(v), t.families.errContact),
  });

export const memberSchema = (t: Dictionary) =>
  z.object({
    family_id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || z.string().uuid().safeParse(v).success, t.members.errFamily),
    first_name: z.string().trim().min(1, t.members.errFirst).max(80),
    middle_name: text(80),
    last_name: z.string().trim().min(1, t.members.errLast).max(80),
    gender: z.enum(["male", "female", "other"], { message: t.members.errGender }),
    date_of_birth: z.string().optional().transform((v) => (v ? v : null))
      .refine((v) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v) <= new Date()), t.members.errDob),
    mobile: z.string().optional().transform((v) => (v ? normalizeMobile(v) : null)).refine((v) => v === null || /^[6-9]\d{9}$/.test(v), t.members.errMobile),
    email: z.string().trim().max(254).optional().transform((v) => (v ? v : null)).refine((v) => v === null || z.string().email().safeParse(v).success, t.members.errEmail),
    father_name: text(120), mother_name: text(120),
    blood_group: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || (BLOOD as readonly string[]).includes(v), t.members.errBlood),
    education: text(150), occupation: text(150), business_details: text(500),
    current_address: text(500), permanent_address: text(500), village: text(100), city: text(100),
    postal_code: z.string().trim().optional().transform((v) => (v ? v : null)).refine((v) => v === null || /^\d{6}$/.test(v), t.members.errPostal),
    status: z.enum(["active", "inactive", "deceased", "migrated"]).default("active"),
    notes: text(2000),
  });

export const relationSchema = z.object({
  related_member_id: z.string().uuid(),
  choice: z.enum(["father", "mother", "son", "daughter", "spouse", "brother", "sister", "other"]),
});
export const documentSchema = (t: Dictionary) => z.object({ title: z.string().trim().min(1, t.documents.errTitle).max(150) });
