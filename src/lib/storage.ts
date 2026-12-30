import type { SupabaseClient } from "@supabase/supabase-js";
import { checkUpload, DOC_TYPES, IMAGE_TYPES, type FileCheck } from "@/lib/files";
export const BUCKET = "member-files";
export const FINANCE_BUCKET = "finance-files";

export async function validateFile(file: FormDataEntryValue | null, kind: "image" | "doc"): Promise<FileCheck | null> {
  if (!(file instanceof File) || file.size === 0) return null; // nothing uploaded
  return checkUpload(file, kind === "image" ? IMAGE_TYPES : DOC_TYPES);
}
/** Storage paths are generated server-side only (never from user-supplied filenames). */
export async function putFile(supabase: SupabaseClient, folder: string, check: Extract<FileCheck, { ok: true }>, bucket: string = BUCKET) {
  const path = `${folder}/${crypto.randomUUID()}.${check.ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, check.bytes, { contentType: check.mime, upsert: false });
  return error ? null : path;
}
export async function signedUrl(supabase: SupabaseClient, path: string | null | undefined, seconds = 3600, bucket: string = BUCKET) {
  if (!path) return null;
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}
export async function signedUrlMap(supabase: SupabaseClient, paths: (string | null | undefined)[], seconds = 3600, bucket: string = BUCKET) {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  const map = new Map<string, string>();
  if (!list.length) return map;
  const { data } = await supabase.storage.from(bucket).createSignedUrls(list, seconds);
  data?.forEach((d) => { if (d.path && d.signedUrl) map.set(d.path, d.signedUrl); });
  return map;
}
