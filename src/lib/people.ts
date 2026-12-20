import type { Locale } from "@/types";
export type Gender = "male" | "female" | "other";
export type RelationType = "parent" | "spouse" | "sibling" | "other";
export type RelationChoice = "father" | "mother" | "son" | "daughter" | "spouse" | "brother" | "sister" | "other";
export const RELATION_CHOICES: RelationChoice[] = ["father", "mother", "son", "daughter", "spouse", "brother", "sister", "other"];

export const fullName = (m: { first_name: string; middle_name?: string | null; last_name: string }) =>
  [m.first_name, m.middle_name, m.last_name].filter(Boolean).join(" ");

export function calcAge(dob: string | null | undefined, today = new Date()): number | null {
  if (!dob) return null;
  const d = new Date(dob + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age >= 0 ? age : null;
}
export const formatDate = (iso: string | null | undefined, locale: Locale) =>
  iso ? new Intl.DateTimeFormat(locale === "gu" ? "gu-IN" : "en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso)) : "—";

const REQUIRED_GENDER: Partial<Record<RelationChoice, Gender>> = { father: "male", son: "male", brother: "male", mother: "female", daughter: "female", sister: "female" };

/**
 * Converts what the user says ("<selected> is the FATHER of <this member>") into the canonical stored row.
 * Returns null when the selected member's gender contradicts the relation.
 */
export function normalizeRelation(thisId: string, otherId: string, choice: RelationChoice, otherGender: Gender):
  { member_id: string; related_member_id: string; relation_type: RelationType } | null {
  const need = REQUIRED_GENDER[choice];
  if (need && otherGender !== need) return null;
  switch (choice) {
    case "father": case "mother": return { member_id: thisId, related_member_id: otherId, relation_type: "parent" };
    case "son": case "daughter": return { member_id: otherId, related_member_id: thisId, relation_type: "parent" };
    case "spouse": return { member_id: thisId, related_member_id: otherId, relation_type: "spouse" };
    case "brother": case "sister": return { member_id: thisId, related_member_id: otherId, relation_type: "sibling" };
    default: return { member_id: thisId, related_member_id: otherId, relation_type: "other" };
  }
}

export interface RelRow { member_id: string; related_member_id: string; relation_type: RelationType }
/** What is the OTHER person to the viewer? (father/mother/son/daughter/spouse/brother/sister/other) */
export function describeRelation(row: RelRow, viewerId: string, otherGender: Gender): { otherId: string; label: keyof typeof LABEL_FALLBACK } {
  const otherId = row.member_id === viewerId ? row.related_member_id : row.member_id;
  const g = otherGender;
  switch (row.relation_type) {
    case "parent":
      if (row.member_id === viewerId) return { otherId, label: g === "male" ? "father" : g === "female" ? "mother" : "parent" };
      return { otherId, label: g === "male" ? "son" : g === "female" ? "daughter" : "child" };
    case "sibling": return { otherId, label: g === "male" ? "brother" : g === "female" ? "sister" : "sibling" };
    case "spouse": return { otherId, label: "spouse" };
    default: return { otherId, label: "other" };
  }
}
const LABEL_FALLBACK = { father: 1, mother: 1, son: 1, daughter: 1, spouse: 1, brother: 1, sister: 1, other: 1, parent: 1, child: 1, sibling: 1 };
