/**
 * Small, dependency-free charts for the operations dashboard. Server components: plain markup and SVG, with
 * the numbers in the markup (title/aria) so every bar can be read without hovering.
 */

export function BarSeries({ data, label, tone = "ink" }: { data: { label: string; value: number }[]; label: string; tone?: "ink" | "accent" }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((a, d) => a + d.value, 0);
  const every = Math.ceil(data.length / 8);
  return (
    <figure>
      <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={`${label}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
        {data.map((d) => (
          <div key={d.label} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.label}: ${d.value}`}>
            <span
              className={`block min-h-[2px] rounded-t-[3px] ${d.value ? (tone === "accent" ? "bg-accent" : "bg-ink") : "bg-line"} transition-opacity group-hover:opacity-80`}
              style={{ height: `${(d.value / max) * 100}%` }}
            />
            {d.value > 0 && <span className="pointer-events-none absolute -top-5 left-1/2 hidden -translate-x-1/2 rounded bg-ink px-1.5 py-0.5 text-[0.65rem] font-semibold text-white group-hover:block">{d.value}</span>}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-[3px] text-[0.65rem] text-muted" aria-hidden>
        {data.map((d, i) => <span key={d.label} className="flex-1 truncate text-center">{i % every === 0 ? d.label : ""}</span>)}
      </div>
      <figcaption className="sr-only">{label}, total {total}</figcaption>
    </figure>
  );
}

export function HBars({ data, href }: { data: { key: string; label: string; value: number; tone?: string }[]; href?: (key: string) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-2.5">
      {data.map((d) => {
        const row = (
          <>
            <span className="truncate">{d.label}</span>
            <span className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
              <span className={`block h-full rounded-full ${d.tone ?? "bg-ink"}`} style={{ width: `${(d.value / max) * 100}%` }} />
            </span>
            <span className="t-num text-right font-semibold">{d.value}</span>
          </>
        );
        return (
          <li key={d.key}>
            {href ? (
              <a href={href(d.key)} className="grid grid-cols-[minmax(0,150px)_1fr_36px] items-center gap-3 rounded-lg text-sm hover:text-accent">{row}</a>
            ) : (
              <div className="grid grid-cols-[minmax(0,150px)_1fr_36px] items-center gap-3 text-sm">{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Not enough records to say anything honest. */
export function TooFew({ n, need, what }: { n: number; need: number; what: string }) {
  return <p className="t-small rounded-xl bg-surface-2/60 px-4 py-6 text-center">Not enough data yet: {n} {what} in this period; this chart needs at least {need}.</p>;
}
