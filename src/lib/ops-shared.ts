/** Operational shipment rows and the filters shared by the directory (server) and the map (browser). */
// Explicit extension so scripts/test-ops.ts runs under plain Node.
import { STALE_AFTER_HOURS, STATUS_GROUPS, isOpenStatus, statusGroup, type Mode, type Shipment, type ShipmentStatus, type StatusGroup } from "./domain.ts";

/**
 * The slice of a shipment the operational views need. Loaded with a field mask (select), so lists, the
 * dashboard and the map never pull documents, notes or the event history.
 */
export type OpsRow = {
  id: string;
  reference: string;
  trackingNumber: string;
  status: ShipmentStatus;
  group: StatusGroup;
  mode: Mode;
  customerName: string;
  customerEmail: string;
  recipientName: string | null;
  origin: { city: string; countryCode: string; countryName: string; lat: number | null; lng: number | null };
  destination: { city: string; countryCode: string; countryName: string; lat: number | null; lng: number | null };
  lastLocation: { label: string; lat: number; lng: number } | null;
  estimatedDelivery: string | null;
  deliveredAt: string | null;
  exceptionNote: string | null;
  createdAt: string;
  updatedAt: string;
  lastEventAt: string;
  /** Open and no tracking update for STALE_AFTER_HOURS. */
  stale: boolean;
  /** Open and past its estimated delivery date. */
  overdue: boolean;
  /** Missing information staff should complete. */
  incomplete: string[];
  attention: boolean;
};

const place = (p: Shipment["origin"] | undefined) => ({
  city: p?.city ?? "",
  countryCode: p?.countryCode ?? "",
  countryName: p?.countryName ?? "",
  lat: typeof p?.lat === "number" ? p.lat : null,
  lng: typeof p?.lng === "number" ? p.lng : null,
});

export function toRow(id: string, d: Partial<Shipment>, today = new Date().toISOString().slice(0, 10)): OpsRow {
  const status = (d.status ?? "created") as ShipmentStatus;
  const open = isOpenStatus(status);
  const lastEventAt = d.lastEventAt ?? d.updatedAt ?? d.createdAt ?? new Date(0).toISOString();
  const stale = open && Date.now() - new Date(lastEventAt).getTime() > STALE_AFTER_HOURS * 36e5;
  const overdue = open && !!d.estimatedDelivery && d.estimatedDelivery.slice(0, 10) < today;
  const origin = place(d.origin);
  const destination = place(d.destination);
  const incomplete: string[] = [];
  if (open) {
    if (!d.deliveryAddress) incomplete.push("delivery address");
    if (!d.estimatedDelivery) incomplete.push("estimated delivery");
    if (origin.lat == null || destination.lat == null) incomplete.push("map location");
  }
  return {
    id,
    reference: d.reference ?? "",
    trackingNumber: d.trackingNumber ?? "",
    status,
    group: statusGroup(status),
    mode: (d.mode ?? "road") as Mode,
    customerName: d.customerName ?? "",
    customerEmail: d.customerEmail ?? "",
    recipientName: d.recipient?.name ?? null,
    origin,
    destination,
    lastLocation: d.lastLocation ?? null,
    estimatedDelivery: d.estimatedDelivery ?? null,
    deliveredAt: d.deliveredAt ?? null,
    exceptionNote: d.exceptionNote ?? null,
    createdAt: d.createdAt ?? "",
    updatedAt: d.updatedAt ?? d.createdAt ?? "",
    lastEventAt,
    stale,
    overdue,
    incomplete,
    attention: status === "exception" || status === "on_hold" || stale || overdue,
  };
}

/* ───────── Shared filters for the directory and the map (URL search params) ───────── */

export type OpsFilters = {
  q?: string;
  status?: string; // a status, a group, "open" or "attention"
  mode?: string;
  from?: string; // YYYY-MM-DD, booked on or after
  to?: string; // YYYY-MM-DD, booked on or before
  oc?: string; // origin country code
  dc?: string; // destination country code
};

const day = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

export function readFilters(sp: Record<string, string | string[] | undefined>): OpsFilters {
  const one = (k: string) => {
    const v = sp[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim();
    return s ? s.slice(0, 120) : undefined;
  };
  return { q: one("q"), status: one("status"), mode: one("mode"), from: day(one("from")), to: day(one("to")), oc: one("oc")?.toUpperCase(), dc: one("dc")?.toUpperCase() };
}

/** Firestore range for the booking date filter; the rest is applied in memory on the masked rows. */
export function filterRange(f: OpsFilters) {
  const next = f.to ? new Date(new Date(`${f.to}T00:00:00Z`).getTime() + 864e5).toISOString() : undefined;
  return { from: f.from ? `${f.from}T00:00:00.000Z` : undefined, to: next };
}

export function applyFilters(rows: OpsRow[], f: OpsFilters): OpsRow[] {
  const n = f.q?.toLowerCase().replace(/\s+/g, "");
  return rows.filter((r) => {
    if (f.status) {
      if (f.status === "open") { if (!isOpenStatus(r.status)) return false; }
      else if (f.status === "attention") { if (!r.attention) return false; }
      else if (f.status in STATUS_GROUPS) { if (r.group !== f.status) return false; }
      else if (r.status !== f.status) return false;
    }
    if (f.mode && r.mode !== f.mode) return false;
    if (f.oc && r.origin.countryCode !== f.oc) return false;
    if (f.dc && r.destination.countryCode !== f.dc) return false;
    if (n) {
      const hay = [r.reference, r.trackingNumber, r.customerName, r.customerEmail, r.recipientName, r.origin.city, r.destination.city, r.origin.countryName, r.destination.countryName];
      if (!hay.some((v) => v?.toLowerCase().replace(/\s+/g, "").includes(n))) return false;
    }
    return true;
  });
}

/** Countries that appear as an origin or destination, for the filter menus. */
export function countriesIn(rows: OpsRow[]) {
  const o = new Map<string, string>();
  const d = new Map<string, string>();
  rows.forEach((r) => {
    if (r.origin.countryCode) o.set(r.origin.countryCode, r.origin.countryName);
    if (r.destination.countryCode) d.set(r.destination.countryCode, r.destination.countryName);
  });
  const sort = (m: Map<string, string>) => [...m].sort((a, b) => a[1].localeCompare(b[1]));
  return { origins: sort(o), destinations: sort(d) };
}

export const filtersToQuery = (f: OpsFilters, extra: Record<string, string | undefined> = {}) => {
  const p = new URLSearchParams();
  Object.entries({ ...f, ...extra }).forEach(([k, v]) => v && p.set(k, v));
  const s = p.toString();
  return s ? `?${s}` : "";
};
