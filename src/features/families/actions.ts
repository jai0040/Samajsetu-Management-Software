"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { familySchema } from "@/validation/people";
import { PEOPLE_ROLES, formToObject, zodFieldErrors, mapDbError, type FormState } from "@/features/common";
import { validateFile, putFile } from "@/lib/storage";
import { z } from "zod";

const uuid = z.string().uuid();

async function handlePhoto(supabase: Awaited<ReturnType<typeof createClient>>, fd: FormData, id: string, t: Awaited<ReturnType<typeof getT>>["t"]) {
  const check = await validateFile(fd.get("photo"), "image");
  if (!check) return { path: undefined as string | undefined };
  if (!check.ok) return { error: check.reason === "tooLarge" ? t.feedback.fileTooLarge : check.reason === "type" ? t.feedback.fileType : t.feedback.fileInvalid };
  const path = await putFile(supabase, `families/${id}`, check);
  return path ? { path } : { error: t.feedback.saveFailed };
}

export async function createFamily(_prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  const parsed = familySchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("families").insert({ ...parsed.data, created_by: profile.id }).select("id").single();
  if (error || !data) return { error: t.feedback[mapDbError(error)] };
  const photo = await handlePhoto(supabase, fd, data.id, t);
  if (photo.error) redirect(`/families/${data.id}/edit?err=saveFailed`);
  if (photo.path) await supabase.from("families").update({ photo_path: photo.path }).eq("id", data.id);
  revalidatePath("/families");
  redirect(`/families/${data.id}?msg=saved`);
}

export async function updateFamily(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireRole([...PEOPLE_ROLES]); const { t } = await getT();
  if (!uuid.safeParse(id).success) return { error: t.feedback.notFound };
  const parsed = familySchema(t).safeParse(formToObject(fd));
  if (!parsed.success) return { error: t.feedback.fixErrors, fieldErrors: zodFieldErrors(parsed.error) };
  const supabase = await createClient();
  const headRaw = String(fd.get("head_member_id") ?? "");
  let head: string | null = null;
  if (headRaw) {
    if (!uuid.safeParse(headRaw).success) return { error: t.feedback.fixErrors };
    // The head must be an existing member of THIS family.
    const { data: m } = await supabase.from("members").select("id").eq("id", headRaw).eq("family_id", id).is("archived_at", null).maybeSingle();
    if (!m) return { error: t.feedback.fixErrors, fieldErrors: { head_member_id: t.feedback.fixErrors } };
    head = headRaw;
  }
  const patch: Record<string, unknown> = { ...parsed.data, head_member_id: head, updated_by: profile.id };
  const photo = await handlePhoto(supabase, fd, id, t);
  if (photo.error) return { error: photo.error, fieldErrors: { photo: photo.error } };
  if (photo.path) patch.photo_path = photo.path;
  const { error } = await supabase.from("families").update(patch).eq("id", id);
  if (error) return { error: t.feedback[mapDbError(error)] };
  revalidatePath("/families"); revalidatePath(`/families/${id}`);
  redirect(`/families/${id}?msg=saved`);
}

export async function archiveFamily(id: string) {
  const profile = await requireRole([...PEOPLE_ROLES]);
  if (!uuid.safeParse(id).success) redirect("/families");
  const supabase = await createClient();
  const { count } = await supabase.from("members").select("id", { count: "exact", head: true }).eq("family_id", id).is("archived_at", null);
  if (count) redirect(`/families/${id}?err=familyHasMembers`);
  const { error } = await supabase.from("families").update({ archived_at: new Date().toISOString(), archived_by: profile.id, head_member_id: null }).eq("id", id);
  revalidatePath("/families");
  redirect(error ? `/families/${id}?err=saveFailed` : `/families?msg=archived`);
}
export async function restoreFamily(id: string) {
  await requireRole([...PEOPLE_ROLES]);
  if (!uuid.safeParse(id).success) redirect("/families");
  const supabase = await createClient();
  const { error } = await supabase.from("families").update({ archived_at: null, archived_by: null }).eq("id", id);
  revalidatePath("/families"); revalidatePath(`/families/${id}`);
  redirect(`/families/${id}?${error ? "err=saveFailed" : "msg=restored"}`);
}
