"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { MODE_LABEL, SHIPMENT_STATUS_LABEL, type Mode, type ShipmentStatus } from "@/lib/domain";
import { TrackingMap, type RouteNote } from "./TrackingMap";
import { useJourney, type PublicEvent } from "./Journey";

type Place = { city: string; countryName: string; lat: number | null; lng: number | null };
const fmt = (iso: string | null, time = false) =>
  iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit" } : {}), timeZone: "UTC" }).format(new Date(iso)) + (time ? " UTC" : "") : null;

/**
 * The dossier's map column: the interactive map on screen, a short geographic summary under it, and for print
 * either a picture of the map taken just before printing or, if the map never loaded, the route diagram.
 */
export function DossierMap(props: {
  origin: Place;
  destination: Place;
  events: PublicEvent[];
  mode: Mode;
  status: ShipmentStatus;
  lastLocation: { label: string; lat: number; lng: number } | null;
  lastLocationAt: string | null;
  eta: string | null;
  deliveredAt: string | null;
  diagram: React.ReactNode;
  /** screen: the interactive map; print: the picture of it (or the diagram) for the printed dossier. */
  variant: "screen" | "print";
}) {
  const [note, setNote] = useState<RouteNote | null>(null);
  const { snapshot, setSnapshot } = useJourney();
  const mapped = [props.origin, props.destination].some((p) => p.lat != null && p.lng != null) || props.events.some((e) => e.lat != null);
  const checkpoints = new Set(props.events.filter((e) => e.lat != null && e.lng != null).map((e) => `${e.lat!.toFixed(4)},${e.lng!.toFixed(4)}`)).size;
  const rows: [string, string][] = [
    ["Origin", `${props.origin.city}, ${props.origin.countryName}${props.origin.lat == null ? " (not mapped)" : ""}`],
    ["Destination", `${props.destination.city}, ${props.destination.countryName}${props.destination.lat == null ? " (not mapped)" : ""}`],
    ["Transport", MODE_LABEL[props.mode]],
    ["Status", SHIPMENT_STATUS_LABEL[props.status]],
    ["Last recorded location", props.lastLocation ? `${props.lastLocation.label}${props.lastLocationAt ? ` · ${fmt(props.lastLocationAt, true)}` : ""}` : "No located update yet"],
    [props.deliveredAt ? "Delivered" : "Estimated delivery", fmt(props.deliveredAt) ?? fmt(props.eta) ?? "Not confirmed yet"],
    ["Mapped checkpoints", String(checkpoints)],
  ];

  return (
    <section aria-label="Route" className="print:break-inside-avoid">
      {props.variant === "print" && <h3 className="t-eyebrow mb-3">Route</h3>}
      {props.variant === "screen" ? (
        mapped ? (
          <TrackingMap
            origin={props.origin}
            destination={props.destination}
            events={props.events}
            mode={props.mode}
            status={props.status}
            lastLocation={props.lastLocation}
            onRoute={setNote}
            onSnapshot={setSnapshot}
          />
        ) : (
          <p className="card p-6 text-sm text-muted">Map unavailable: neither end of this shipment has a mapped location yet.</p>
        )
      ) : snapshot ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={snapshot} alt="Map of the shipment route" className="w-full rounded-lg border border-line" />
      ) : (
        props.diagram
      )}
      <dl className="card mt-3 grid gap-x-5 gap-y-2.5 p-5 text-sm sm:grid-cols-2 print:mt-2 print:rounded-none print:p-0 print:shadow-none">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-medium break-words">{v}</dd>
          </div>
        ))}
        {note && <p className="text-xs text-muted sm:col-span-2">{note.text}</p>}
      </dl>
    </section>
  );
}

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-secondary btn-sm print:hidden">
      <Printer aria-hidden className="size-4" /> Print dossier
    </button>
  );
}
