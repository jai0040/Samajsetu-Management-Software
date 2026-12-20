"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { memberSchema, documentSchema } from "@/validation/people";
import { relationSchema } from "@/validation/people";
import { PEOPLE_ROLES, formToObject, zodFieldErrors, mapDbError, type FormState } from "@/features/common";
import { validateFile, putFile, BUCKET } from "@/lib/storage";
import { normalizeRelation, type Gender } from "@/lib/people";

const uuid = z.string().uuid();
type T = Awaited<ReturnType<typeof getT>>["t"];
const fileErr = (r: "tooLarge" | "type" | "invalid", t: T) => (r === "tooLarge" ? t.feedback.fileTooLarge : r === "type" ? t.feedback.fileType : t.feedback.fileInvalid);

async function uploadPhoto(supabase: Awaited<ReturnType<typeof createClient>>, fd: FormData, id: string, t: T) {
  const check = await validateFile(fd.get("photo"), "image");
  if (!check) return {};
  if (!check.ok) return { error: fileErr(check.reason, t) };
  const path = await putFile(supabase, `members/${id}`, check);
  return path ? { path } : { error: t.feedback.saveFailed };
}

export async function createMember(_prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  const parsed = memberSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const supabase = await createClient();
  // Validate the photo BEFORE inserting so a bad file doesn't leave a half-created member.
  const pre = await validateFile(fd.get("photo"), "image");
  if (pre && !pre.ok) return { error: fileErr(pre.reason, t), fieldErrors: { photo: fileErr(pre.reason, t) } };
  const { data, error } = await supabase.from("members").insert({ ...parsed.data, created_by: profile.id }).select("id").single();
  if (error || !data) return { error: t.feedback[mapDbError(error)] };
  const up = await uploadPhoto(supabase, fd, data.id, t);
  if (up.path) await supabase.from("members").update({ photo_path: up.path }).eq("id", data.id);
  revalidatePath("/members");
  redirect(`/members/${data.id}?msg=saved`);
}

export async function updateMember(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  if (!uuid.safeParse(id).success) return { error: t.feedback.notFound };
  const parsed = memberSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const supabase = await createClient();
  const patch: Record<string, unknown> = { ...parsed.data, updated_by: profile.id };
  const up = await uploadPhoto(supabase, fd, id, t);
  if (up.error) return { error: up.error, fieldErrors: { photo: up.error } };
  if (up.path) patch.photo_path = up.path;
  const { error } = await supabase.from("members").update(patch).eq("id", id);
  if (error) return { error: t.feedback[mapDbError(error)] };
  // If the member moved away from a family they headed, clear that headship.
  await supabase.from("families").update({ head_member_id: null }).eq("head_member_id", id).neq("id", parsed.data.family_id ?? "00000000-0000-0000-0000-000000000000");
  revalidatePath("/members"); revalidatePath(`/members/${id}`);
  redirect(`/members/${id}?msg=saved`);
}

export async function archiveMember(id: string) {
  const profile = await requireRole([...PEOPLE_ROLES]);
  if (!uuid.safeParse(id).success) redirect("/members");
  const supabase = await createClient();
  const { error } = await supabase.from("members").update({ archived_at: new Date().toISOString(), archived_by: profile.id }).eq("id", id);
  await supabase.from("families").update({ head_member_id: null }).eq("head_member_id", id);
  revalidatePath("/members");
  redirect(error ? `/members/${id}?err=saveFailed` : "/members?msg=archived");
}
export async function restoreMember(id: string) {
  await requireRole([...PEOPLE_ROLES]);
  if (!uuid.safeParse(id).success) redirect("/members");
  const supabase = await createClient();
  const { error } = await supabase.from("members").update({ archived_at: null, archived_by: null }).eq("id", id);
  revalidatePath("/members"); revalidatePath(`/members/${id}`);
  redirect(`/members/${id}?${error ? "err=saveFailed" : "msg=restored"}`);
}

// ---- relationships ----------------------------------------------------------------
export async function addRelationship(memberId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  if (!uuid.safeParse(memberId).success) return { error: t.feedback.notFound };
  const parsed = relationSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors };
  if (parsed.data.related_member_id === memberId) return { error: t.feedback.bothSame };
  const supabase = await createClient();
  const { data: other } = await supabase.from("members").select("id, gender").eq("id", parsed.data.related_member_id).is("archived_at", null).maybeSingle();
  if (!other) return { error: t.feedback.notFound };
  const row = normalizeRelation(memberId, other.id, parsed.data.choice, other.gender as Gender);
  if (!row) return { error: t.feedback.genderMismatch };
  const { error } = await supabase.from("relationships").insert(row);   // unique index + cycle trigger enforce integrity
  if (error) return { error: t.feedback[mapDbError(error)] };
  revalidatePath(`/members/${memberId}`); revalidatePath("/family-tree");
  return {};
}
export async function removeRelationship(memberId: string, relId: string) {
  await requireRole([...PEOPLE_ROLES]);
  if (!uuid.safeParse(relId).success || !uuid.safeParse(memberId).success) redirect("/members");
  const supabase = await createClient();
  await supabase.from("relationships").delete().eq("id", relId).or(`member_id.eq.${memberId},related_member_id.eq.${memberId}`);
  revalidatePath(`/members/${memberId}`); revalidatePath("/family-tree");
  redirect(`/members/${memberId}?msg=removed`);
}

// ---- documents --------------------------------------------------------------------
export async function uploadDocument(memberId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  if (!uuid.safeParse(memberId).success) return { error: t.feedback.notFound };
  const parsed = documentSchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const check = await validateFile(fd.get("file"), "doc");
  if (!check) return { error: t.documents.errFile, fieldErrors: { file: t.documents.errFile } };
  if (!check.ok) return { error: fileErr(check.reason, t), fieldErrors: { file: fileErr(check.reason, t) } };
  const supabase = await createClient();
  const { data: m } = await supabase.from("members").select("id").eq("id", memberId).maybeSingle();
  if (!m) return { error: t.feedback.notFound };
  const path = await putFile(supabase, `members/${memberId}/docs`, check);
  if (!path) return { error: t.feedback.saveFailed };
  const original = (fd.get("file") as File).name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || `file.${check.ext}`;
  const { error } = await supabase.from("documents").insert({ member_id: memberId, title: parsed.data.title, file_name: original, storage_path: path, mime_type: check.mime, size_bytes: check.bytes.length, uploaded_by: profile.id });
  if (error) { await supabase.storage.from(BUCKET).remove([path]); return { error: t.feedback[mapDbError(error)] }; }
  revalidatePath(`/members/${memberId}`);
  return {};
}
export async function deleteDocument(memberId: string, docId: string) {
  await requireRole([...PEOPLE_ROLES]);
  if (!uuid.safeParse(docId).success || !uuid.safeParse(memberId).success) redirect("/members");
  const supabase = await createClient();
  const { data: d } = await supabase.from("documents").select("storage_path").eq("id", docId).eq("member_id", memberId).maybeSingle();
  if (d) { await supabase.storage.from(BUCKET).remove([d.storage_path]); await supabase.from("documents").delete().eq("id", docId); }
  revalidatePath(`/members/${memberId}`);
  redirect(`/members/${memberId}?msg=removed`);
}
