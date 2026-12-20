"use client";
import { useRef } from "react";
import { Button } from "./button";
import { useI18n } from "@/lib/i18n/client";

/** Destructive action behind a native <dialog> confirmation. `action` is a server action bound to its id. */
export function ConfirmButton({ action, label, title, body, variant = "secondary", icon }: {
  action: (fd: FormData) => void | Promise<void>; label: string; title: string; body: string; variant?: "secondary" | "danger" | "ghost"; icon?: React.ReactNode;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant={variant} aria-label={label || title} onClick={() => ref.current?.showModal()}>{icon}{label}</Button>
      <dialog ref={ref} className="w-[90vw] max-w-md rounded-xl2 p-0 shadow-xl backdrop:bg-black/40">
        <form action={action} className="space-y-4 p-6">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <p className="text-sm text-ink-soft">{body}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => ref.current?.close()}>{t.common.cancel}</Button>
            <Button type="submit" variant="danger">{t.actions.confirm}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
