import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types";

/** Returns the active profile of the signed-in user, or null. Cached per request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles").select("id, full_name, email, role, is_active, preferred_locale").eq("id", user.id).single();
  if (!data || !data.is_active) return null;
  return data as Profile;
});

/** Server-side guard. Use in every protected layout/page/action. */
export async function requireRole(allowed?: UserRole[]): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (allowed && !allowed.includes(profile.role)) redirect("/forbidden");
  return profile;
}
