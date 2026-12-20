import { describe, it, expect } from "vitest";
import { normalizeRelation, describeRelation, calcAge } from "./people";
import { sanitizeSearch } from "./search";
import { sniffMime } from "./files";
import { buildTree, type TreePerson } from "@/features/tree/build-tree";

describe("normalizeRelation", () => {
  it("father → parent row (this child, other parent)", () => {
    expect(normalizeRelation("A", "B", "father", "male")).toEqual({ member_id: "A", related_member_id: "B", relation_type: "parent" });
  });
  it("son → parent row reversed", () => {
    expect(normalizeRelation("A", "B", "son", "male")).toEqual({ member_id: "B", related_member_id: "A", relation_type: "parent" });
  });
  it("rejects gender mismatch", () => {
    expect(normalizeRelation("A", "B", "father", "female")).toBeNull();
    expect(normalizeRelation("A", "B", "sister", "male")).toBeNull();
  });
  it("spouse/other have no gender requirement", () => {
    expect(normalizeRelation("A", "B", "spouse", "other")?.relation_type).toBe("spouse");
  });
});

describe("describeRelation", () => {
  const row = { member_id: "child", related_member_id: "dad", relation_type: "parent" as const };
  it("from child's view the other is father", () => expect(describeRelation(row, "child", "male").label).toBe("father"));
  it("from dad's view the other is son", () => expect(describeRelation(row, "dad", "male").label).toBe("son"));
  it("daughter by gender", () => expect(describeRelation(row, "dad", "female").label).toBe("daughter"));
});

describe("helpers", () => {
  it("sanitizeSearch strips PostgREST syntax", () => {
    expect(sanitizeSearch("a,b)or(id.eq.1%_*")).not.toMatch(/[,()%*_]/);
    expect(sanitizeSearch("  patel   raj ")).toBe("patel raj");
  });
  it("calcAge", () => {
    expect(calcAge("2000-06-15", new Date("2026-06-14"))).toBe(25);
    expect(calcAge("2000-06-15", new Date("2026-06-15"))).toBe(26);
    expect(calcAge(null)).toBeNull();
  });
  it("sniffMime detects real types and rejects others", () => {
    expect(sniffMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffMime(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe("application/pdf");
    expect(sniffMime(new TextEncoder().encode("<script>alert(1)</script>"))).toBeNull();
  });
});

const P = (id: string, name: string, gender: TreePerson["gender"] = "male"): TreePerson => ({ id, name, gender, code: id });
describe("buildTree", () => {
  const people = [P("g", "Grandpa"), P("gm", "Grandma", "female"), P("f", "Father"), P("m", "Mother", "female"), P("c1", "Child1"), P("c2", "Child2", "female"), P("x", "Loner")];
  const rels = [
    { member_id: "g", related_member_id: "gm", relation_type: "spouse" as const },
    { member_id: "f", related_member_id: "g", relation_type: "parent" as const },
    { member_id: "f", related_member_id: "gm", relation_type: "parent" as const },
    { member_id: "f", related_member_id: "m", relation_type: "spouse" as const },
    { member_id: "c1", related_member_id: "f", relation_type: "parent" as const },
    { member_id: "c2", related_member_id: "m", relation_type: "parent" as const },
  ];
  const t = buildTree(people, rels);
  it("has one root couple with 3 generations", () => {
    expect(t.roots).toHaveLength(1);
    expect(t.roots[0].people.map((p) => p.id).sort()).toEqual(["g", "gm"]);
    expect(t.roots[0].children[0].people.map((p) => p.id).sort()).toEqual(["f", "m"]);
    expect(t.roots[0].children[0].children.map((n) => n.people[0].id).sort()).toEqual(["c1", "c2"]);
  });
  it("lists unrelated members separately and shows everyone exactly once", () => {
    expect(t.unlinked.map((p) => p.id)).toEqual(["x"]);
    const seen: string[] = [];
    const walk = (n: any) => { n.people.forEach((p: any) => seen.push(p.id)); n.children.forEach(walk); };
    t.roots.forEach(walk);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length + t.unlinked.length).toBe(people.length);
  });
});
