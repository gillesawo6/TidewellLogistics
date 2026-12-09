/**
 * The customer-facing milestone line for a shipment, built only from recorded tracking events.
 * Pure; safe on server and client. Explicit extension so scripts/test-ops.ts runs under plain Node.
 */
import { SHIPMENT_PATH, type ShipmentStatus } from "./domain.ts";

export const MILESTONE_LABEL: Record<ShipmentStatus, string> = {
  created: "Registered",
  awaiting_pickup: "Awaiting collection",
  picked_up: "Collected",
  processing: "Processing",
  in_transit: "In transit",
  customs: "Customs clearance",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  exception: "Delayed",
  on_hold: "On hold",
  cancelled: "Cancelled",
};

export type Milestone = {
  status: ShipmentStatus;
  label: string;
  /** done: an event was recorded; current: the shipment's status now; upcoming: expected later; flag: delay, hold or cancellation. */
  state: "done" | "current" | "upcoming" | "flag";
  /** When it was first recorded. */
  at: string | null;
};

/**
 * Steps on the normal path that have an event are shown as done; steps the shipment passed without an event are
 * left out (never implied); steps after the furthest recorded one are upcoming, unless the shipment is delivered
 * or cancelled. Customs appears only for international shipments or when a customs event exists. A delay, hold
 * or cancellation is shown as a flag after the last recorded step.
 */
export function buildMilestones(status: ShipmentStatus, events: { status: ShipmentStatus; at: string }[], international: boolean): Milestone[] {
  const first = new Map<ShipmentStatus, string>();
  [...events].sort((a, b) => a.at.localeCompare(b.at)).forEach((e) => { if (!first.has(e.status)) first.set(e.status, e.at); });
  const path = SHIPMENT_PATH.filter((s) => s !== "customs" || international || first.has("customs"));
  const recorded = path.filter((s) => first.has(s) || s === status);
  const furthest = recorded.length ? path.indexOf(recorded[recorded.length - 1]) : -1;
  const flagged = status === "exception" || status === "on_hold" || status === "cancelled";
  const closed = status === "delivered" || status === "cancelled";

  const out: Milestone[] = [];
  path.forEach((s, i) => {
    if (i <= furthest) {
      if (!first.has(s) && s !== status) return; // passed without a recorded event: not shown
      out.push({ status: s, label: MILESTONE_LABEL[s], state: s === status && !flagged && s !== "delivered" ? "current" : "done", at: first.get(s) ?? null });
    } else if (!closed) {
      out.push({ status: s, label: MILESTONE_LABEL[s], state: "upcoming", at: null });
    }
  });
  if (flagged) {
    const at = [...events].filter((e) => e.status === status).sort((a, b) => b.at.localeCompare(a.at))[0]?.at ?? null;
    const insertAt = out.findIndex((m) => m.state === "upcoming");
    const flag: Milestone = { status, label: MILESTONE_LABEL[status], state: "flag", at };
    if (insertAt === -1) out.push(flag);
    else out.splice(insertAt, 0, flag);
  }
  return out;
}

/** The next step the shipment is expected to reach, if any. */
export const nextMilestone = (m: Milestone[]) => m.find((x) => x.state === "upcoming") ?? null;
