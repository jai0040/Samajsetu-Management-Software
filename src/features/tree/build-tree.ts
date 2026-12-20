import type { RelRow } from "@/lib/people";

export interface TreePerson { id: string; name: string; gender: "male" | "female" | "other"; code: string; external?: boolean; photo?: string | null }
export interface TreeNode { people: TreePerson[]; children: TreeNode[] }
export interface BuiltTree { roots: TreeNode[]; unlinked: TreePerson[] }

/** Builds a multi-generation tree. Each node is a person plus spouses; children hang below. Every person appears once. */
export function buildTree(people: TreePerson[], rels: RelRow[]): BuiltTree {
  const byId = new Map(people.map((p) => [p.id, p]));
  const parentsOf = new Map<string, string[]>(); const childrenOf = new Map<string, string[]>(); const spouses = new Map<string, string[]>();
  const push = (m: Map<string, string[]>, k: string, v: string) => { const a = m.get(k) ?? []; if (!a.includes(v)) a.push(v); m.set(k, a); };
  for (const r of rels) {
    if (!byId.has(r.member_id) || !byId.has(r.related_member_id)) continue;
    if (r.relation_type === "parent") { push(parentsOf, r.member_id, r.related_member_id); push(childrenOf, r.related_member_id, r.member_id); }
    else if (r.relation_type === "spouse") { push(spouses, r.member_id, r.related_member_id); push(spouses, r.related_member_id, r.member_id); }
  }
  const visited = new Set<string>();
  const build = (id: string): TreeNode => {
    const unit = [id, ...(spouses.get(id) ?? []).filter((s) => !visited.has(s))].filter((x, i, a) => a.indexOf(x) === i);
    unit.forEach((u) => visited.add(u));
    const kids: string[] = [];
    for (const u of unit) for (const c of childrenOf.get(u) ?? []) if (!visited.has(c) && !kids.includes(c)) kids.push(c);
    const children: TreeNode[] = [];
    for (const c of kids) if (!visited.has(c)) children.push(build(c));
    return { people: unit.map((u) => byId.get(u)!), children };
  };
  const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name));
  const hasLinks = (id: string) => (childrenOf.get(id)?.length ?? 0) + (parentsOf.get(id)?.length ?? 0) + (spouses.get(id)?.length ?? 0) > 0;
  const roots: TreeNode[] = [];
  for (const p of sorted) if (!visited.has(p.id) && !(parentsOf.get(p.id)?.length) && hasLinks(p.id)) roots.push(build(p.id));
  // Remaining linked people (e.g. only reachable via cycles of spouses) still get displayed once.
  for (const p of sorted) if (!visited.has(p.id) && hasLinks(p.id)) roots.push(build(p.id));
  const unlinked = sorted.filter((p) => !visited.has(p.id));
  return { roots, unlinked };
}
