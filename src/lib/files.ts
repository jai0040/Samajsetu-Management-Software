export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const DOC_TYPES = [...IMAGE_TYPES, "application/pdf"] as const;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** Detects the real type from magic bytes (never trust the browser-supplied MIME type or filename). */
export function sniffMime(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "application/pdf";
  return null;
}
export type FileCheck = { ok: true; mime: string; ext: string; bytes: Uint8Array } | { ok: false; reason: "tooLarge" | "type" | "invalid" };

export async function checkUpload(file: File, allowed: readonly string[]): Promise<FileCheck> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, reason: "tooLarge" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (!mime) return { ok: false, reason: "type" };
  if (!allowed.includes(mime)) return { ok: false, reason: "type" };
  if (file.type && file.type !== mime && !(file.type === "image/jpg" && mime === "image/jpeg")) return { ok: false, reason: "invalid" };
  return { ok: true, mime, ext: EXT[mime], bytes };
}
