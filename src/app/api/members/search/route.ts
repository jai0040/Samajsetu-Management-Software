import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch } from "@/lib/search";
import { fullName } from "@/lib/people";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (profile.role !== "super_admin" && profile.role !== "secretary") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const q = sanitizeSearch(req.nextUrl.searchParams.get("q"), 40).toLowerCase();
  if (q.length < 2) return NextResponse.json([]);
  const exclude = req.nextUrl.searchParams.get("exclude");
  const supabase = await createClient();
  let query = supabase.from("members").select("id, member_code, first_name, middle_name, last_name, gender, village, city")
    .is("archived_at", null).ilike("search_text", `%${q}%`).order("first_name").limit(10);
  if (exclude && /^[0-9a-f-]{36}$/i.test(exclude)) query = query.neq("id", exclude);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "failed" }, { status: 500 });
  return NextResponse.json((data ?? []).map((m) => ({ id: m.id, code: m.member_code, name: fullName(m), gender: m.gender, place: m.village || m.city || "" })),
    { headers: { "Cache-Control": "no-store" } });
}
