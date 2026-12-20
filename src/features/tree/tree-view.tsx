import Link from "next/link";
import type { TreeNode, TreePerson } from "./build-tree";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

function PersonCard({ p, externalLabel }: { p: TreePerson; externalLabel: string }) {
  return (
    <Link href={`/members/${p.id}`} title={p.code}
      className={cn("flex w-36 flex-col items-center gap-1.5 rounded-xl border bg-white p-3 text-center shadow-sm transition hover:shadow-md",
        p.gender === "female" ? "border-pink-200" : p.gender === "male" ? "border-sky-200" : "border-surface-line", p.external && "border-dashed opacity-80")}>
      <Avatar name={p.name} src={p.photo} size={44} />
      <span className="line-clamp-2 text-xs font-semibold leading-tight">{p.name}</span>
      <span className="text-[10px] text-ink-soft">{p.external ? externalLabel : p.code}</span>
    </Link>
  );
}
function Node({ node, externalLabel }: { node: TreeNode; externalLabel: string }) {
  return (
    <li>
      <div className="inline-flex items-center gap-1.5 rounded-2xl bg-brand-50/60 p-1.5">
        {node.people.map((p, i) => (<span key={p.id} className="flex items-center gap-1.5">{i > 0 && <span aria-hidden className="text-brand-500">♥</span>}<PersonCard p={p} externalLabel={externalLabel} /></span>))}
      </div>
      {node.children.length > 0 && <ul>{node.children.map((c) => <Node key={c.people[0].id} node={c} externalLabel={externalLabel} />)}</ul>}
    </li>
  );
}
export function TreeView({ roots, externalLabel }: { roots: TreeNode[]; externalLabel: string }) {
  return (
    <div className="overflow-x-auto pb-4">
      <div className="family-tree inline-flex min-w-full justify-center gap-10">
        {roots.map((r) => <ul key={r.people[0].id}><Node node={r} externalLabel={externalLabel} /></ul>)}
      </div>
    </div>
  );
}
