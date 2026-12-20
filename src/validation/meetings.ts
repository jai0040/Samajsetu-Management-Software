import { z } from "zod";
import type { Dictionary } from "@/locales/en";
import { istInputToIso } from "@/lib/datetime";

const text = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));

export const meetingSchema = (t: Dictionary) =>
  z.object({
    title: z.string().trim().min(3, t.meetings.errTitle).max(150, t.meetings.errTitle),
    starts_at: z.string().transform((v, ctx) => { const iso = istInputToIso(v); if (!iso) ctx.addIssue({ code: "custom", message: t.meetings.errDate }); return iso ?? ""; }),
    ends_at: z.string().optional().transform((v, ctx) => { if (!v) return null; const iso = istInputToIso(v); if (!iso) { ctx.addIssue({ code: "custom", message: t.meetings.errDate }); return null; } return iso; }),
    venue: text(200), description: text(2000), agenda: text(5000), decisions: text(5000),
    status: z.enum(["scheduled", "completed", "cancelled"], { message: t.meetings.errStatus }).default("scheduled"),
  }).superRefine((v, ctx) => {
    if (v.ends_at && v.starts_at && v.ends_at < v.starts_at) ctx.addIssue({ code: "custom", path: ["ends_at"], message: t.meetings.errEnds });
  });
export const attendanceStatusSchema = z.enum(["invited", "present", "absent", "excused"]);
