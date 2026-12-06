"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";

export type Option<T> = { key: string; label: string; detail?: string; prefix?: string; value: T };

/**
 * Accessible searchable select (WAI-ARIA combobox with listbox popup).
 * Arrow keys move, Enter picks, Escape closes, typing filters. Options load from `load(query)`.
 */
export function Combobox<T>({
  label, value, onChange, load, placeholder, disabled, error, hint, allowCustom, customLabel = (q) => `Use “${q}” as typed`, emptyText = "No matches", name, required,
}: {
  label: string;
  value: Option<T> | null;
  onChange: (o: Option<T> | null) => void;
  load: (q: string) => Promise<{ options: Option<T>[]; total?: number }>;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  hint?: string;
  allowCustom?: (q: string) => Option<T>;
  customLabel?: (q: string) => string;
  emptyText?: string;
  name?: string;
  required?: boolean;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Option<T>[]>([]);
  const [total, setTotal] = useState<number | undefined>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const reqId = useRef(0);

  // Debounced load whenever the query changes while open.
  useEffect(() => {
    if (!open) return;
    const my = ++reqId.current;
    setLoading(true);
    setFailed(false);
    const t = setTimeout(
      () => {
        load(query)
          .then((r) => {
            if (my !== reqId.current) return;
            setOptions(r.options);
            setTotal(r.total);
            setActive(0);
          })
          .catch(() => my === reqId.current && setFailed(true))
          .finally(() => my === reqId.current && setLoading(false));
      },
      query ? 140 : 0,
    );
    return () => clearTimeout(t);
  }, [query, open, load]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const custom = allowCustom && !loading && query.trim().length > 1 && !options.some((o) => o.label.toLowerCase() === query.trim().toLowerCase()) ? allowCustom(query.trim()) : null;
  const items = custom ? [...options, custom] : options;

  function pick(o: Option<T>) {
    onChange(o);
    setOpen(false);
    setQuery("");
    inputRef.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      if (open && items[active]) {
        e.preventDefault();
        pick(items[active]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setQuery("");
      }
    } else if (e.key === "Home" && open) {
      setActive(0);
    } else if (e.key === "End" && open) {
      setActive(items.length - 1);
    }
  }

  const display = open ? query : value ? value.label : "";

  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && (setOpen(false), setQuery(""))}>
      <label htmlFor={id} className="label">
        {label}
        {required && <span className="text-accent"> *</span>}
      </label>
      <div className="relative">
        {value?.prefix && !open && (
          <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg">
            {value.prefix}
          </span>
        )}
        <input
          ref={inputRef}
          id={id}
          name={name}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && items[active] ? `${id}-opt-${active}` : undefined}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          autoComplete="off"
          disabled={disabled}
          value={display}
          placeholder={value ? value.label : placeholder}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={`input pr-10 ${value?.prefix && !open ? "pl-11" : ""}`}
        />
        <span aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted">
          {loading && open ? <Loader2 className="size-4 animate-spin" /> : <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />}
        </span>
      </div>
      {open && (
        <div className="glass absolute inset-x-0 top-full z-30 mt-2 origin-top animate-[menu_160ms_var(--ease-out)] overflow-hidden rounded-2xl">
          <ul ref={listRef} id={listId} role="listbox" aria-label={label} className="max-h-72 overflow-y-auto overscroll-contain p-1.5">
            {items.map((o, i) => {
              const selected = value?.key === o.key;
              const isCustom = custom && o === custom;
              return (
                <li
                  key={o.key + i}
                  id={`${id}-opt-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => pick(o)}
                  onPointerMove={() => setActive(i)}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-[0.95rem] ${i === active ? "bg-ink text-white" : "text-ink"} ${isCustom ? "border-t border-line" : ""}`}
                >
                  {o.prefix && <span aria-hidden className="text-lg">{o.prefix}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{isCustom ? customLabel(query.trim()) : o.label}</span>
                    {o.detail && !isCustom && <span className={`block truncate text-xs ${i === active ? "text-white/70" : "text-muted"}`}>{o.detail}</span>}
                  </span>
                  {selected && <Check aria-hidden className="size-4 shrink-0" />}
                </li>
              );
            })}
            {!loading && !failed && items.length === 0 && <li className="px-3 py-3 text-sm text-muted">{emptyText}</li>}
            {failed && <li className="px-3 py-3 text-sm text-danger">Couldn&rsquo;t load options. Check your connection and try again.</li>}
            {loading && items.length === 0 && (
              <li className="space-y-2 p-2" aria-hidden>
                <div className="skeleton h-5 w-2/3" />
                <div className="skeleton h-5 w-1/2" />
                <div className="skeleton h-5 w-3/5" />
              </li>
            )}
          </ul>
          {total !== undefined && total > options.length && (
            <p className="border-t border-line px-4 py-2 text-xs text-muted">
              Showing {options.length} of {total.toLocaleString()}. Type to narrow the list.
            </p>
          )}
        </div>
      )}
      {error ? (
        <p id={`${id}-err`} className="err" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
