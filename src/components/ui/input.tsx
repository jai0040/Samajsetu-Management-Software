import { forwardRef, useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }>(
  ({ label, error, className, id, ...p }, ref) => {
    const auto = useId(); const iid = id ?? auto; const eid = `${iid}-err`;
    return (
      <div className="space-y-1.5">
        <label htmlFor={iid} className="block text-sm font-medium text-ink">{label}</label>
        <input ref={ref} id={iid} aria-invalid={!!error} aria-describedby={error ? eid : undefined}
          className={cn("h-11 w-full rounded-lg border bg-white px-3.5 text-sm text-ink placeholder:text-ink-mute transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200",
            error ? "border-red-400" : "border-surface-line", className)} {...p} />
        {error && <p id={eid} role="alert" className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }
);
Input.displayName = "Input";
