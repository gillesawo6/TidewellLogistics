import { SHIPMENT_PATH, SHIPMENT_STATUS_LABEL, type ShipmentStatus } from "@/lib/domain";
import { fmtDateTime } from "@/lib/site";

type Ev = { id: string; status: ShipmentStatus; title: string; description?: string | null; location?: string | null; at: string };

/** Progress rail across the normal path; an exception, hold or cancellation shows the rail as halted. */
export function ProgressRail({ status }: { status: ShipmentStatus }) {
  const idx = SHIPMENT_PATH.indexOf(status);
  const exception = idx === -1;
  return (
    <div>
      <div className="flex items-center gap-1.5" aria-hidden>
        {SHIPMENT_PATH.map((st, i) => (
          <span
            key={st}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${exception ? "bg-danger/25" : i <= idx ? (st === "delivered" ? "bg-ok" : "bg-ink") : "bg-line"}`}
          />
        ))}
      </div>
      <div className="mt-2.5 hidden justify-between text-xs text-muted md:flex">
        {SHIPMENT_PATH.map((st, i) => (
          <span key={st} className={i === idx ? "font-semibold text-ink" : ""}>
            {SHIPMENT_STATUS_LABEL[st]}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Timeline({ events }: { events: Ev[] }) {
  if (!events.length) return <p className="t-small">No updates yet.</p>;
  return (
    <ol className="relative">
      {events.map((e, i) => {
        const first = i === 0;
        const tone = e.status === "exception" || e.status === "cancelled" ? "bg-danger" : e.status === "on_hold" ? "bg-warn" : e.status === "delivered" ? "bg-ok" : first ? "bg-accent" : "bg-[#c9c1b1]";
        return (
          <li key={e.id} className="relative grid grid-cols-[24px_1fr] gap-4 pb-7 last:pb-0">
            {i < events.length - 1 && <span aria-hidden className="absolute bottom-0 left-[11px] top-6 w-px bg-line" />}
            <span aria-hidden className="relative mt-1 grid size-6 place-items-center">
              <span className={`size-2.5 rounded-full ${tone} ${first ? "shadow-[0_0_0_5px_var(--color-accent-soft)]" : ""}`} />
            </span>
            <div>
              <p className={`font-semibold tracking-[-0.01em] ${first ? "text-ink" : "text-ink-2"}`}>{e.title}</p>
              {e.description && <p className="t-body mt-0.5 text-[0.95rem]">{e.description}</p>}
              <p className="t-small mt-1">
                <time dateTime={e.at}>{fmtDateTime(e.at)}</time>
                {e.location ? ` · ${e.location}` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
