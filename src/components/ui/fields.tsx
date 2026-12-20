import { forwardRef, useId, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const base = "w-full rounded-lg border bg-white px-3.5 text-sm text-ink placeholder:text-ink-mute transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200";
function Wrap({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">{label}</label>
      {children}
      {error && <p id={`${id}-err`} role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }>(
  ({ label, error, className, id, children, ...p }, ref) => {
    const a = useId(); const i = id ?? a;
    return <Wrap id={i} label={label} error={error}>
      <select ref={ref} id={i} aria-invalid={!!error} aria-describedby={error ? `${i}-err` : undefined} className={cn(base, "h-11", error ? "border-red-400" : "border-surface-line", className)} {...p}>{children}</select>
    </Wrap>;
  });
Select.displayName = "Select";
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }>(
  ({ label, error, className, id, ...p }, ref) => {
    const a = useId(); const i = id ?? a;
    return <Wrap id={i} label={label} error={error}>
      <textarea ref={ref} id={i} rows={3} aria-invalid={!!error} aria-describedby={error ? `${i}-err` : undefined} className={cn(base, "py-2.5", error ? "border-red-400" : "border-surface-line", className)} {...p} />
    </Wrap>;
  });
Textarea.displayName = "Textarea";
export function FileField({ label, name, error, accept }: { label: string; name: string; error?: string; accept: string }) {
  const id = useId();
  return <Wrap id={id} label={label} error={error}>
    <input id={id} name={name} type="file" accept={accept} className="block w-full text-sm text-ink-soft file:mr-3 file:h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100" />
  </Wrap>;
}
