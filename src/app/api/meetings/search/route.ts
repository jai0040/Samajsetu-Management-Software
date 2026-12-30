import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch } from "@/lib/search";
import { formatDay } from "@/lib/datetime";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!["super_admin", "secretary", "treasurer"].includes(profile.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const q = sanitizeSearch(req.nextUrl.searchParams.get("q"), 40).toLowerCase();
  if (q.length < 2) return NextResponse.json([]);
  const supabase = await createClient();
  const { data, error } = await supabase.from("meeting_directory").select("id, meeting_code, title, starts_at").is("archived_at", null).neq("status", "cancelled").ilike("search_text", `%${q}%`).order("starts_at", { ascending: false }).limit(10);
  if (error) return NextResponse.json({ error: "failed" }, { status: 500 });
  return NextResponse.json((data ?? []).map((m) => ({ id: m.id, code: m.meeting_code, name: m.title, gender: "", place: formatDay(m.starts_at, "en") })), { headers: { "Cache-Control": "no-store" } });
}
