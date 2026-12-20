export type Locale = "gu" | "en";
export type UserRole = "super_admin" | "secretary" | "treasurer" | "member";
export interface Profile {
  id: string; full_name: string; email: string; role: UserRole; is_active: boolean; preferred_locale: Locale;
}
