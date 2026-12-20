"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { meetingSchema, attendanceStatusSchema } from "@/validation/meetings";
import { PEOPLE_ROLES, formToObject, zodFieldErrors, mapDbError, type FormState } from "@/features/common";

const uuid = z.string().uuid();
const bad = (id: string) => !uuid.safeParse(id).success;

export async function createMeeting(_prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  const parsed = meetingSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("meetings").insert({ ...parsed.data, created_by: profile.id }).select("id").single();
  if (error || !data) return { error: t.feedback[mapDbError(error)] };
  revalidatePath("/meetings"); revalidatePath("/dashboard");
  redirect(`/meetings/${data.id}?msg=saved`);
}

export async function updateMeeting(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  if (bad(id)) return { error: t.feedback.notFound };
  const parsed = meetingSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("meetings").update({ ...parsed.data, updated_by: profile.id }).eq("id", id);
  if (error) return { error: t.feedback[mapDbError(error)] };
  revalidatePath("/meetings"); revalidatePath(`/meetings/${id}`); revalidatePath("/dashboard");
  redirect(`/meetings/${id}?msg=saved`);
}

export async function setMeetingStatus(id: string, status: "scheduled" | "completed" | "cancelled") {
  const profile = await requireRole([...PEOPLE_ROLES]);
  if (bad(id) || !["scheduled", "completed", "cancelled"].includes(status)) redirect("/meetings");
  const supabase = await createClient();
  const { error } = await supabase.from("meetings").update({ status, updated_by: profile.id }).eq("id", id);
  revalidatePath("/meetings"); revalidatePath(`/meetings/${id}`); revalidatePath("/dashboard");
  redirect(`/meetings/${id}?${error ? "err=saveFailed" : "msg=saved"}`);
}
export async function archiveMeeting(id: string) {
  const profile = await requireRole([...PEOPLE_ROLES]);
  if (bad(id)) redirect("/meetings");
  const supabase = await createClient();
  const { error } = await supabase.from("meetings").update({ archived_at: new Date().toISOString(), archived_by: profile.id }).eq("id", id);
  revalidatePath("/meetings"); revalidatePath("/dashboard");
  redirect(error ? `/meetings/${id}?err=saveFailed` : "/meetings?msg=archived");
}
export async function restoreMeeting(id: string) {
  await requireRole([...PEOPLE_ROLES]);
  if (bad(id)) redirect("/meetings");
  const supabase = await createClient();
  const { error } = await supabase.from("meetings").update({ archived_at: null, archived_by: null }).eq("id", id);
  revalidatePath("/meetings"); revalidatePath(`/meetings/${id}`); revalidatePath("/dashboard");
  redirect(`/meetings/${id}?${error ? "err=saveFailed" : "msg=restored"}`);
}

// ---- attendance ------------------------------------------------------------------------
export async function addAttendee(meetingId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  const memberId = String(fd.get("member_id") ?? "");
  if (bad(meetingId) || bad(memberId)) return { error: t.feedback.fixErrors };
  const supabase = await createClient();
  const { data: m } = await supabase.from("members").select("id").eq("id", memberId).is("archived_at", null).maybeSingle();
  if (!m) return { error: t.feedback.notFound };
  const { error } = await supabase.from("attendance").insert({ meeting_id: meetingId, member_id: memberId });
  if (error) return { error: error.code === "23505" ? t.roster.alreadyListed : t.feedback[mapDbError(error)] };
  revalidatePath(`/meetings/${meetingId}`);
  return {};
}
export async function addFamilyAttendees(meetingId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  const familyId = String(fd.get("family_id") ?? "");
  if (bad(meetingId) || bad(familyId)) return { error: t.feedback.fixErrors };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_family_attendees", { p_meeting: meetingId, p_family: familyId });
  if (error) return { error: t.feedback[mapDbError(error)] };
  revalidatePath(`/meetings/${meetingId}`);
  return { error: undefined, fieldErrors: { _added: String(data ?? 0) } };
}
export async function addAllActiveAttendees(meetingId: string) {
  await requireRole([...PEOPLE_ROLES]);
  if (bad(meetingId)) redirect("/meetings");
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_all_active_attendees", { p_meeting: meetingId });
  revalidatePath(`/meetings/${meetingId}`);
  redirect(`/meetings/${meetingId}?${error ? "err=saveFailed" : "msg=saved"}`);
}
/** Bound as (meetingId, memberId, status) and used directly as a <form action>. Re-renders in place. */
export async function setAttendance(meetingId: string, memberId: string, status: string) {
  const profile = await requireRole([...PEOPLE_ROLES]);
  const st = attendanceStatusSchema.safeParse(status);
  if (bad(meetingId) || bad(memberId) || !st.success) return;
  const supabase = await createClient();
  await supabase.from("attendance").update({ status: st.data, marked_by: profile.id, marked_at: new Date().toISOString() }).eq("meeting_id", meetingId).eq("member_id", memberId);
  revalidatePath(`/meetings/${meetingId}`);
}
export async function bulkSetAttendance(meetingId: string, from: string, to: string) {
  await requireRole([...PEOPLE_ROLES]);
  const f = attendanceStatusSchema.safeParse(from), tt = attendanceStatusSchema.safeParse(to);
  if (bad(meetingId) || !f.success || !tt.success) redirect("/meetings");
  const supabase = await createClient();
  const { error } = await supabase.rpc("bulk_set_attendance", { p_meeting: meetingId, p_from: f.data, p_to: tt.data });
  revalidatePath(`/meetings/${meetingId}`);
  redirect(`/meetings/${meetingId}?${error ? "err=saveFailed" : "msg=saved"}`);
}
export async function removeAttendee(meetingId: string, memberId: string) {
  await requireRole([...PEOPLE_ROLES]);
  if (bad(meetingId) || bad(memberId)) return;
  const supabase = await createClient();
  await supabase.from("attendance").delete().eq("meeting_id", meetingId).eq("member_id", memberId);
  revalidatePath(`/meetings/${meetingId}`);
}
