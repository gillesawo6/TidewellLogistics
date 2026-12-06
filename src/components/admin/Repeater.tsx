"use client";

import { Plus, Trash2 } from "lucide-react";

type FieldDef<T> = { key: keyof T & string; label: string; type?: "text" | "textarea" | "email" | "url" | "number" | "checkbox"; placeholder?: string; wide?: boolean };

/** Editable list of small records (values, phones, offices…). */
export function Repeater<T extends Record<string, unknown>>({ label, items, onChange, fields, blank, max = 10 }: { label: string; items: T[]; onChange: (v: T[]) => void; fields: FieldDef<T>[]; blank: T; max?: number }) {
  const update = (i: number, k: string, v: unknown) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <ul className="space-y-3">
        {items.map((it, i) => (
          <li key={i} className="grid gap-2 rounded-2xl bg-surface-2/50 p-3 sm:grid-cols-[repeat(auto-fit,minmax(160px,1fr))_44px]">
            {fields.map((f) => {
              const id = `${label}-${i}-${f.key}`.replace(/\s/g, "-");
              return f.type === "checkbox" ? (
                <label key={f.key} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={!!it[f.key]} onChange={(e) => update(i, f.key, e.target.checked)} className="size-5 accent-[var(--color-ink)]" /> {f.label}</label>
              ) : (
                <div key={f.key} className={f.wide ? "sm:col-span-full" : ""}>
                  <label className="sr-only" htmlFor={id}>{f.label}</label>
                  {f.type === "textarea" ? (
                    <textarea id={id} className="input !min-h-20" rows={2} placeholder={f.placeholder ?? f.label} value={String(it[f.key] ?? "")} onChange={(e) => update(i, f.key, e.target.value)} />
                  ) : (
                    <input id={id} type={f.type === "number" ? "text" : f.type ?? "text"} inputMode={f.type === "number" ? "decimal" : undefined} className="input" placeholder={f.placeholder ?? f.label} value={it[f.key] == null ? "" : String(it[f.key])} onChange={(e) => update(i, f.key, f.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)} />
                  )}
                </div>
              );
            })}
            <button type="button" className="grid size-11 place-items-center self-start rounded-xl text-muted hover:bg-surface hover:text-danger" aria-label={`Remove item ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {items.length < max && (
        <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => onChange([...items, { ...blank }])}>
          <Plus className="size-4" aria-hidden /> Add
        </button>
      )}
    </fieldset>
  );
}
