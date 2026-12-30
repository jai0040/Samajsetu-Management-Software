import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch } from "@/lib/search";

export const dynamic = "force-dynamic";

/** Reads the LIMITED member_directory view (no phone/address/DOB) so the Treasurer can pick a payer without access to member records. */
export async function GET(req: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!["super_admin", "secretary", "treasurer"].includes(profile.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const q = sanitizeSearch(req.nextUrl.searchParams.get("q"), 40).toLowerCase();
  if (q.length < 2) return NextResponse.json([]);
  const exclude = req.nextUrl.searchParams.get("exclude");
  const supabase = await createClient();
  let query = supabase.from("member_directory").select("id, member_code, member_name, gender, village, city").is("archived_at", null).ilike("search_text", `%${q}%`).order("member_name").limit(10);
  if (exclude && /^[0-9a-f-]{36}$/i.test(exclude)) query = query.neq("id", exclude);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "failed" }, { status: 500 });
  return NextResponse.json((data ?? []).map((m) => ({ id: m.id, code: m.member_code, name: m.member_name, gender: m.gender, place: m.village || m.city || "" })), { headers: { "Cache-Control": "no-store" } });
}
