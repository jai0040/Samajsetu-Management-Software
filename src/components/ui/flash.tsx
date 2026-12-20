import { CheckCircle2, AlertCircle } from "lucide-react";
import type { Dictionary } from "@/locales/en";

/** Shows a message selected by a whitelisted dictionary key from ?msg= / ?err= (never renders raw query text). */
export function Flash({ t, msg, err }: { t: Dictionary; msg?: string; err?: string }) {
  const fb = t.feedback as Record<string, string>;
  const text = err ? fb[err] : msg ? fb[msg] : undefined;
  if (!text) return null;
  const bad = !!err;
  const Icon = bad ? AlertCircle : CheckCircle2;
  return (
    <div role={bad ? "alert" : "status"} className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${bad ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
      <Icon className="h-4 w-4 shrink-0" />{text}
    </div>
  );
}
