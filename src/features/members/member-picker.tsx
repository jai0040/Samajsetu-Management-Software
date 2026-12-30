"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

interface Hit { id: string; code: string; name: string; gender: string; place: string }

/** Debounced server-backed combobox (scales to thousands of members). Submits the chosen id via a hidden input. */
export function MemberPicker({ name = "related_member_id", exclude, label, endpoint = "/api/members/search", placeholder, initial }: { name?: string; exclude?: string; label: string; endpoint?: string; placeholder?: string; initial?: { id: string; name: string; code: string } }) {
  const { t } = useI18n();
  const [q, setQ] = useState(""); const [hits, setHits] = useState<Hit[]>([]); const [chosen, setChosen] = useState<Hit | null>(initial ? { ...initial, gender: "", place: "" } : null);
  const [state, setState] = useState<"idle" | "loading" | "done">("idle"); const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (chosen || q.trim().length < 2) { setHits([]); setState("idle"); return; }
    setState("loading");
    clearTimeout(timer.current);
    const ctl = new AbortController();
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`${endpoint}?q=${encodeURIComponent(q)}${exclude ? `&exclude=${exclude}` : ""}`, { signal: ctl.signal });
        setHits(r.ok ? await r.json() : []); setState("done");
      } catch { /* aborted */ }
    }, 250);
    return () => { clearTimeout(timer.current); ctl.abort(); };
  }, [q, chosen, exclude, endpoint]);

  return (
    <div className="relative space-y-1.5">
      <label htmlFor={`${name}-q`} className="block text-sm font-medium text-ink">{label}</label>
      <input type="hidden" name={name} value={chosen?.id ?? ""} />
      {chosen ? (
        <div className="flex h-11 items-center justify-between rounded-lg border border-brand-300 bg-brand-50 px-3.5 text-sm">
          <span className="truncate font-medium">{chosen.name} <span className="text-ink-soft">({chosen.code})</span></span>
          <button type="button" className="ml-2 text-brand-700 underline" onClick={() => { setChosen(null); setQ(""); }}>✕</button>
        </div>
      ) : (
        <input id={`${name}-q`} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder={placeholder ?? t.members.searchPlaceholder} role="combobox" aria-expanded={hits.length > 0}
          className="h-11 w-full rounded-lg border border-surface-line bg-white px-3.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
      )}
      {!chosen && (q.trim().length < 2
        ? <p className="text-xs text-ink-mute">{t.relations.pickHint}</p>
        : state === "loading" ? <p className="text-xs text-ink-mute">{t.relations.searching}</p>
        : state === "done" && hits.length === 0 ? <p className="text-xs text-ink-mute">{t.relations.noMatch}</p> : null)}
      {hits.length > 0 && (
        <ul role="listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-surface-line bg-white shadow-lg">
          {hits.map((h) => (
            <li key={h.id}>
              <button type="button" role="option" aria-selected="false" onClick={() => { setChosen(h); setHits([]); }}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-brand-50">
                <span className="truncate font-medium">{h.name}</span><span className="shrink-0 text-xs text-ink-soft">{h.code}{h.place ? ` · ${h.place}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
