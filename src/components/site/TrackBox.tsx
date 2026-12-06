"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Search } from "lucide-react";

/** Tracking entry used in the hero and on /track. Navigates to /track?n=… which looks the number up server-side. */
export function TrackBox({
  tone = "glass", defaultValue = "", autoFocus, label,
}: { tone?: "glass" | "plain"; defaultValue?: string; autoFocus?: boolean; label?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = value.replace(/\s+/g, "").toUpperCase();
    if (!n) return setError("Enter a tracking number.");
    if (!/^[A-Z0-9-]{6,24}$/.test(n)) return setError("Tracking numbers contain letters and digits only, like TW + 11 digits.");
    setError(null);
    setPending(true);
    router.push(`/track?n=${encodeURIComponent(n)}`);
  }

  const glass = tone === "glass";
  return (
    <form onSubmit={submit} role="search" aria-label="Track a shipment" noValidate>
      <label htmlFor="track-n" className={label ? `mb-2.5 block text-sm font-semibold ${glass ? "text-white" : "text-ink"}` : "sr-only"}>
        {label ?? "Tracking number"}
      </label>
      <div
        className={`flex items-center gap-2 rounded-full p-1.5 ${glass ? "glass" : "panel-raised p-2 transition-shadow focus-within:shadow-[0_0_0_2px_var(--color-ink),0_18px_40px_-22px_rgb(14_23_38/0.28)]"}`}
      >
        <Search aria-hidden className="ml-2 size-5 shrink-0 text-muted" />
        <input
          id="track-n"
          name="n"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Tracking number, e.g. TW…"
          aria-invalid={!!error}
          aria-describedby={error ? "track-err" : glass ? undefined : "track-hint"}
          className="t-mono min-h-11 w-full min-w-0 rounded-full bg-transparent px-2 text-[1rem] text-ink focus-visible:rounded-full placeholder:font-sans placeholder:text-muted placeholder:transition-opacity focus:placeholder:opacity-50"
        />
        <button type="submit" className={`btn btn-primary shrink-0 ${glass ? "" : "btn-lg"}`} disabled={pending}>
          {pending ? "Looking…" : "Track"}
          <ArrowRight aria-hidden className="arrow size-4" />
        </button>
      </div>
      {!glass && !error && (
        <p id="track-hint" className="t-tag mt-3 pl-5 text-[0.7rem] text-muted">
          Format: TW + 11 digits — on your booking email and in your portal
        </p>
      )}
      {error && (
        <p id="track-err" role="alert" className={`mt-2 text-sm font-medium ${glass ? "text-white" : "mt-3 pl-5 text-danger"}`}>
          {error}
        </p>
      )}
    </form>
  );
}
