"use client";
import { useActionState } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import { signIn, type LoginState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/client";

export function LoginForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{state.error}
        </div>
      )}
      <Input name="email" type="email" autoComplete="username" inputMode="email" label={t.login.email} error={state.fieldErrors?.email} required />
      <Input name="password" type="password" autoComplete="current-password" label={t.login.password} error={state.fieldErrors?.password} required />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? (<><Loader2 className="h-4 w-4 animate-spin" />{t.login.submitting}</>) : t.login.submit}
      </Button>
    </form>
  );
}
