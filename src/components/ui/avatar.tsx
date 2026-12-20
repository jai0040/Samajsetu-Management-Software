import { cn } from "@/lib/utils";
export function Avatar({ name, src, size = 40, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const initials = name.split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const style = { width: size, height: size, fontSize: Math.max(12, size / 2.8) };
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" style={style} className={cn("shrink-0 rounded-full object-cover", className)} />
    : <span aria-hidden style={style} className={cn("flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700", className)}>{initials}</span>;
}
