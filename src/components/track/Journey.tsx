"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { SHIPMENT_STATUS_LABEL, type ShipmentStatus } from "@/lib/domain";

export type PublicEvent = { id: string; status: ShipmentStatus; title: string; description: string | null; location: string | null; lat: number | null; lng: number | null; at: string };

/** Which tracking event is selected; shared by the history list and the map so each can point at the other. */
type Sel = { id: string | null; source: "list" | "map" | null };
type J = {
  sel: Sel;
  select: (id: string | null, source: "list" | "map") => void;
  /** A picture of the on-screen map, taken just before printing, for the printed dossier. */
  snapshot: string | null;
  setSnapshot: (s: string | null) => void;
};
const Ctx = createContext<J | null>(null);

export function JourneyProvider({ children }: { children: React.ReactNode }) {
  const [sel, setSel] = useState<Sel>({ id: null, source: null });
  const [snapshot, setSnapshot] = useState<string | null>(null);
  return <Ctx.Provider value={{ sel, select: (id, source) => setSel({ id, source }), snapshot, setSnapshot }}>{children}</Ctx.Provider>;
}
export function useJourney() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useJourney outside JourneyProvider");
  return c;
}

const date = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso));

/**
 * The shipment event record, newest first. An event with a mapped location can be selected to show it on the map;
 * selecting a checkpoint on the map highlights its event here.
 */
export function HistoryList({ events }: { events: PublicEvent[] }) {
  const { sel, select } = useJourney();
  const refs = useRef(new Map<string, HTMLLIElement>());
  useEffect(() => {
    if (sel.source === "map" && sel.id) refs.current.get(sel.id)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [sel]);
  if (!events.length) return <p className="t-small">No updates yet.</p>;
  return (
    <ol className="relative">
      {events.map((e, i) => {
        const latest = i === 0;
        const on = sel.id === e.id;
        const mapped = e.lat != null && e.lng != null;
        const tone = e.status === "exception" || e.status === "cancelled" ? "bg-danger" : e.status === "on_hold" ? "bg-warn" : e.status === "delivered" ? "bg-ok" : latest ? "bg-accent" : "bg-[#c9c1b1]";
        const body = (
          <>
            <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold tracking-[-0.01em] ${latest ? "text-ink" : "text-ink-2"}`}>
              {e.title}
              {latest && <span className="chip chip-accent !h-5 !text-[0.68rem] print:hidden">Latest</span>}
            </p>
            {e.description && <p className="t-body mt-0.5 text-[0.95rem]">{e.description}</p>}
            <p className="t-small mt-1">
              <time dateTime={e.at}>{date(e.at)} · {time(e.at)} UTC</time>
              {e.location ? ` · ${e.location}` : ""}
              <span className="text-muted"> · {SHIPMENT_STATUS_LABEL[e.status]}</span>
            </p>
          </>
        );
        return (
          <li key={e.id} ref={(el) => { if (el) refs.current.set(e.id, el); else refs.current.delete(e.id); }} className="relative grid grid-cols-[24px_1fr] gap-4 pb-6 last:pb-0 print:break-inside-avoid">
            {i < events.length - 1 && <span aria-hidden className="absolute bottom-0 left-[11px] top-6 w-px bg-line" />}
            <span aria-hidden className="relative mt-1 grid size-6 place-items-center">
              <span className={`size-2.5 rounded-full ${tone} ${latest ? "shadow-[0_0_0_5px_var(--color-accent-soft)]" : ""}`} />
            </span>
            {mapped ? (
              <button
                type="button"
                onClick={() => select(on ? null : e.id, "list")}
                aria-pressed={on}
                className={`-mx-2 -my-1 rounded-xl px-2 py-1 text-left transition-colors print:m-0 print:p-0 ${on ? "bg-accent-soft/70" : "hover:bg-surface-2/60"}`}
              >
                {body}
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden"><MapPin aria-hidden className="size-3" /> {on ? "Shown on the map" : "Show on the map"}</span>
              </button>
            ) : (
              <div>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
