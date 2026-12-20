import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch } from "@/lib/search";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (profile.role !== "super_admin" && profile.role !== "secretary") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const q = sanitizeSearch(req.nextUrl.searchParams.get("q"), 40).toLowerCase();
  if (q.length < 2) return NextResponse.json([]);
  const supabase = await createClient();
  const { data, error } = await supabase.from("families").select("id, family_code, name, village_city").is("archived_at", null).ilike("search_text", `%${q}%`).order("name").limit(10);
  if (error) return NextResponse.json({ error: "failed" }, { status: 500 });
  return NextResponse.json((data ?? []).map((f) => ({ id: f.id, code: f.family_code, name: f.name, gender: "", place: f.village_city ?? "" })), { headers: { "Cache-Control": "no-store" } });
}
