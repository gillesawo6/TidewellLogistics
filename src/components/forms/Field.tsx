"use client";
import { useId } from "react";

export function Field({
  label, error, hint, required, children, className = "",
}: { label: string; error?: string; hint?: string; required?: boolean; className?: string; children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode }) {
  const id = useId();
  const desc = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
        {required && <span className="text-accent"> *</span>}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": desc })}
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
