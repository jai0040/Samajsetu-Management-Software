"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n";
import { loginSchema } from "@/validation/auth";

export interface LoginState { error?: string; fieldErrors?: { email?: string; password?: string } }

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const { t } = await getT();
  const parsed = loginSchema(t).safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) {
    const f = parsed.error.flatten().fieldErrors;
    return { fieldErrors: { email: f.email?.[0], password: f.password?.[0] } };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  // Generic message: never reveal whether the email exists.
  if (error || !data.user) return { error: t.login.invalid };

  const { data: profile } = await supabase.from("profiles").select("is_active, preferred_locale").eq("id", data.user.id).single();
  if (!profile) { await supabase.auth.signOut(); return { error: t.login.noProfile }; }
  if (!profile.is_active) { await supabase.auth.signOut(); return { error: t.login.inactive }; }

  const h = await headers();
  await supabase.from("login_history").insert({
    user_id: data.user.id,
    ip_address: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    user_agent: h.get("user-agent")?.slice(0, 300) ?? null,
  });
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
