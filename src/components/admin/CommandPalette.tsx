"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Search, CornerDownLeft } from "lucide-react";
import { globalSearch, type SearchHit } from "@/app/admin/actions";

type Nav = { href: string; label: string };
type Entry = { key: string; kind: string; label: string; sub?: string; href: string };

/**
 * Ctrl/⌘ K: jump to any admin page, or find a shipment, quote, enquiry or customer by tracking number,
 * reference or email. Arrow keys move, Enter opens, Escape closes.
 */
export function CommandPalette({ nav }: { nav: Nav[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  const seq = useRef(0);

  const open = () => {
    dialog.current?.showModal();
    requestAnimationFrame(() => input.current?.select());
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Debounced server search; a newer query discards older answers.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      setError(false);
      return;
    }
    const n = ++seq.current;
    const t = setTimeout(() => {
      start(async () => {
        try {
          const r = await globalSearch(term);
          if (n === seq.current) { setHits(r); setError(false); }
        } catch {
          if (n === seq.current) setError(true);
        }
      });
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  const entries: Entry[] = useMemo(() => {
    const term = q.trim().toLowerCase();
    const pages = nav.filter((p) => !term || p.label.toLowerCase().includes(term)).map((p) => ({ key: `n${p.href}`, kind: "Go to", label: p.label, href: p.href }));
    return [...hits.map((h, i) => ({ key: `h${i}${h.href}`, kind: h.kind, label: h.label, sub: h.sub, href: h.href })), ...pages];
  }, [q, hits, nav]);
  useEffect(() => setActive(0), [entries.length, q]);

  const go = (e: Entry | undefined) => {
    if (!e) return;
    dialog.current?.close();
    setQ("");
    router.push(e.href);
  };

  return (
    <>
      <button type="button" onClick={open} className="flex min-h-10 w-full items-center gap-2 rounded-xl bg-surface px-3 text-sm text-muted shadow-[0_0_0_1px_var(--color-line)] hover:text-ink sm:w-[260px] lg:w-[340px]">
        <Search className="size-4" aria-hidden />
        <span className="flex-1 truncate text-left">Search or jump to…</span>
        <kbd className="hidden rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[0.7rem] sm:inline">Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search and navigation"
        className="mx-auto mt-[12vh] w-[min(640px,calc(100%-24px))] overflow-hidden rounded-2xl bg-surface p-0 text-ink shadow-[0_0_0_1px_var(--color-line),var(--shadow-lift)] backdrop:bg-night/40 backdrop:backdrop-blur-[2px]"
        onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}
      >
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search className="size-4 text-muted" aria-hidden />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(entries.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); go(entries[active]); }
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="cmd-list"
            aria-activedescendant={entries[active] ? `cmd-${active}` : undefined}
            placeholder="Tracking number, reference, email, or a page name"
            className="h-14 flex-1 bg-transparent text-[0.98rem] outline-none"
          />
          {pending && <span className="text-xs text-muted">Searching…</span>}
        </div>
        <ul id="cmd-list" role="listbox" className="max-h-[56vh] overflow-y-auto p-2">
          {entries.map((e, i) => (
            <li key={e.key} id={`cmd-${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseMove={() => setActive(i)}
                onClick={() => go(e)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${i === active ? "bg-surface-2" : ""}`}
              >
                <span className="w-[68px] shrink-0 text-[0.7rem] font-semibold uppercase tracking-[0.06em] text-muted">{e.kind}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-medium ${e.kind !== "Go to" ? "font-mono" : ""}`}>{e.label}</span>
                  {e.sub && <span className="block truncate text-xs text-muted">{e.sub}</span>}
                </span>
                {i === active && <CornerDownLeft className="size-4 text-muted" aria-hidden />}
              </button>
            </li>
          ))}
          {entries.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted">
              {error ? "Search failed. Try again." : q.trim().length >= 2 && !pending ? "Nothing found. Search matches the start of a tracking number, reference or email." : "Type at least two characters."}
            </li>
          )}
        </ul>
      </dialog>
    </>
  );
}
