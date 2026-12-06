import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { enqueueEmail } from "@/lib/email/queue";
import { MODE_LABEL, SHIPMENT_STATUS_LABEL, type Shipment, type ShipmentEvent, type ShipmentStatus } from "@/lib/domain";
import type { TemplateName } from "@/lib/email/templates";
import { fmtDate, placeLabel } from "@/lib/site";
import { ActionError, type SessionUser } from "./auth";
import { audit } from "./audit";
import { newTrackingNumber, nextReference } from "./ids";
import { getProfile } from "./notify";

const col = () => adminDb().collection("shipments");
const now = () => new Date().toISOString();
export const shipRoute = (s: Pick<Shipment, "origin" | "destination">) => `${placeLabel(s.origin)} → ${placeLabel(s.destination)}`;

type NewShipment = Omit<Shipment, "id" | "reference" | "trackingNumber" | "status" | "createdAt" | "updatedAt" | "deliveredAt" | "exceptionNote">;

export async function createShipment(input: NewShipment, actor: SessionUser | null, meta: Record<string, unknown> = {}): Promise<Shipment> {
  const [reference, trackingNumber] = await Promise.all([nextReference("shipments", "SH"), newTrackingNumber()]);
  const ref = col().doc();
  const shipment: Omit<Shipment, "id"> = {
    ...input,
    reference,
    trackingNumber,
    status: "created",
    deliveredAt: null,
    exceptionNote: null,
    createdAt: now(),
    updatedAt: now(),
  };
  await ref.set(shipment);
  await ref.collection("events").add({
    status: "created",
    title: "Shipment created",
    description: meta.bookingFromQuote ? `Booked from quotation ${meta.bookingFromQuote}.` : "Booking registered.",
    location: placeLabel(input.origin),
    at: now(),
    createdAt: now(),
    createdBy: actor?.email ?? "customer",
  });
  const full = { id: ref.id, ...shipment } as Shipment;
  await enqueueEmail({
    key: `shipment:${ref.id}:booked`,
    template: "booking_confirmed",
    to: full.customerEmail,
    data: { reference, trackingNumber, route: shipRoute(full), mode: MODE_LABEL[full.mode] },
    related: { kind: "shipment", id: ref.id },
  });
  await audit(actor, "shipment.create", { kind: "shipment", id: ref.id }, { reference, trackingNumber, ...meta });
  return full;
}

export async function getShipment(id: string) {
  const s = await col().doc(id).get();
  return s.exists ? ({ id: s.id, ...s.data() } as Shipment) : null;
}

export async function getEvents(id: string): Promise<ShipmentEvent[]> {
  const snap = await col().doc(id).collection("events").orderBy("at", "desc").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ShipmentEvent);
}

const STATUS_TEMPLATE: Partial<Record<ShipmentStatus, TemplateName>> = {
  picked_up: "shipment_dispatched",
  in_transit: "shipment_dispatched",
  out_for_delivery: "shipment_out_for_delivery",
  delivered: "shipment_delivered",
};

/** Adds a milestone, moves the shipment to its status and tells the customer (if they want updates). */
export async function addEvent(
  id: string,
  ev: { status: ShipmentStatus; title: string; description?: string; location?: string; at: string; notify: boolean },
  actor: SessionUser,
) {
  const s = await getShipment(id);
  if (!s) throw new ActionError("Shipment not found.", "not_found");
  if (s.status === "delivered" && ev.status !== "delivered" && ev.status !== "exception") {
    throw new ActionError("This shipment is already delivered. Record an exception instead if something changed.", "conflict");
  }
  const at = new Date(ev.at).toISOString();
  const evRef = await col().doc(id).collection("events").add({ ...ev, notify: undefined, at, createdAt: now(), createdBy: actor.email });
  await col().doc(id).update({
    status: ev.status,
    updatedAt: now(),
    ...(ev.status === "delivered" ? { deliveredAt: at } : {}),
    ...(ev.status === "exception" ? { exceptionNote: ev.description ?? ev.title } : ev.status !== s.status ? { exceptionNote: null } : {}),
  });
  await audit(actor, "shipment.event", { kind: "shipment", id }, { status: ev.status, title: ev.title });

  if (ev.notify) {
    const profile = await getProfile(s.customerUid);
    const wants = profile ? profile.notify?.shipmentUpdates !== false : true;
    if (wants) {
      const template = STATUS_TEMPLATE[ev.status] ?? "shipment_status";
      await enqueueEmail({
        key: `shipment:${id}:event:${evRef.id}`,
        template,
        to: s.customerEmail,
        data: {
          trackingNumber: s.trackingNumber,
          statusLabel: SHIPMENT_STATUS_LABEL[ev.status],
          title: ev.title,
          description: ev.description,
          location: ev.location,
          route: shipRoute(s),
          destination: placeLabel(s.destination),
          eta: s.estimatedDelivery ? fmtDate(s.estimatedDelivery) : null,
        },
        related: { kind: "shipment", id },
      });
    }
  }
}

/** Public tracking view: status and milestones only, no customer details. */
export async function trackPublic(tn: string) {
  const snap = await col().where("trackingNumber", "==", tn).limit(1).get();
  if (snap.empty) return null;
  const d = snap.docs[0];
  const s = { id: d.id, ...d.data() } as Shipment;
  const events = await getEvents(s.id);
  return {
    trackingNumber: s.trackingNumber,
    reference: s.reference,
    status: s.status,
    mode: s.mode,
    origin: { city: s.origin.city, countryName: s.origin.countryName, countryCode: s.origin.countryCode, lat: s.origin.lat ?? null, lng: s.origin.lng ?? null },
    destination: { city: s.destination.city, countryName: s.destination.countryName, countryCode: s.destination.countryCode, lat: s.destination.lat ?? null, lng: s.destination.lng ?? null },
    estimatedDelivery: s.estimatedDelivery ?? null,
    deliveredAt: s.deliveredAt ?? null,
    exceptionNote: s.exceptionNote ?? null,
    updatedAt: s.updatedAt,
    events: events.map((e) => ({ id: e.id, status: e.status, title: e.title, description: e.description ?? null, location: e.location ?? null, at: e.at })),
  };
}
export type PublicTracking = NonNullable<Awaited<ReturnType<typeof trackPublic>>>;
