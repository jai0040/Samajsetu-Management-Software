import { z } from "zod";
import type { Dictionary } from "@/locales/en";

/** Schema factory so validation messages are localized from the central dictionaries. */
export const loginSchema = (t: Dictionary) =>
  z.object({
    email: z.string().trim().min(1, t.validation.emailRequired).email(t.validation.emailInvalid).max(254),
    password: z.string().min(1, t.validation.passwordRequired).min(8, t.validation.passwordMin).max(128),
  });
export type LoginInput = z.infer<ReturnType<typeof loginSchema>>;
