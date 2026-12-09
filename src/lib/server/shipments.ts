import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { enqueueEmail } from "@/lib/email/queue";
import { HANDLING, MODE_LABEL, SHIPMENT_STATUS_LABEL, canMoveTo, type Shipment, type ShipmentEvent, type ShipmentStatus } from "@/lib/domain";
import type { TemplateName } from "@/lib/email/templates";
import { fmtDate, placeLabel } from "@/lib/site";
import { ActionError, type SessionUser } from "./auth";
import { audit } from "./audit";
import { newTrackingNumber, nextReference } from "./ids";
import { getProfile } from "./notify";
import { resolvePlaceText } from "./locations";

const col = () => adminDb().collection("shipments");
const now = () => new Date().toISOString();
export const shipRoute = (s: Pick<Shipment, "origin" | "destination">) => `${placeLabel(s.origin)} → ${placeLabel(s.destination)}`;

type NewShipment = Omit<Shipment, "id" | "reference" | "trackingNumber" | "status" | "createdAt" | "updatedAt" | "deliveredAt" | "exceptionNote" | "lastEventAt" | "lastLocation" | "createdBy">;

/**
 * Creates the shipment and its first tracking event in one batch.
 *
 * `requestId` makes a submission idempotent: the form sends a random id once per form, the shipment document
 * takes that id, and `create` refuses a second write to it. A double-click or a resubmitted form therefore
 * returns the shipment the first submission made instead of booking it twice.
 */
export async function createShipment(input: NewShipment, actor: SessionUser | null, meta: Record<string, unknown> = {}, requestId?: string): Promise<Shipment> {
  if (requestId) {
    const prior = await col().doc(requestId).get();
    if (prior.exists) return { id: prior.id, ...prior.data() } as Shipment;
  }
  const [reference, trackingNumber] = await Promise.all([nextReference("shipments", "SH"), newTrackingNumber()]);
  const ref = requestId ? col().doc(requestId) : col().doc();
  const at = now();
  const shipment: Omit<Shipment, "id"> = {
    ...input,
    reference,
    trackingNumber,
    status: "created",
    deliveredAt: null,
    exceptionNote: null,
    lastEventAt: at,
    lastLocation: input.origin.lat != null && input.origin.lng != null ? { label: placeLabel(input.origin), lat: input.origin.lat, lng: input.origin.lng } : null,
    createdBy: actor?.email ?? null,
    createdAt: at,
    updatedAt: at,
  };
  const batch = adminDb().batch();
  batch.create(ref, stripUndefined(shipment));
  batch.create(ref.collection("events").doc(), {
    status: "created",
    title: "Shipment created",
    description: meta.bookingFromQuote ? `Booked from quotation ${meta.bookingFromQuote}.` : "Booking registered.",
    location: placeLabel(input.origin),
    lat: input.origin.lat ?? null,
    lng: input.origin.lng ?? null,
    at,
    createdAt: at,
    createdBy: actor?.email ?? "customer",
  });
  try {
    await batch.commit();
  } catch (e) {
    // ALREADY_EXISTS: a parallel submission with the same request id won; return its shipment.
    if (requestId && (e as { code?: number }).code === 6) {
      const won = await col().doc(requestId).get();
      if (won.exists) return { id: won.id, ...won.data() } as Shipment;
    }
    throw e;
  }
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

/** Firestore rejects undefined values; optional form fields arrive as undefined. */
function stripUndefined<T extends Record<string, unknown>>(o: T): T {
  return JSON.parse(JSON.stringify(o)) as T;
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

/**
 * Posts a tracking event and moves the shipment to its status, atomically.
 *
 * Inside one transaction: read the shipment, check the transition is allowed from its current status, write the
 * event, and update status, timestamps and the last known location. Two staff posting at once cannot both move
 * the shipment from the same starting status, and a failure leaves neither write behind.
 */
export async function addEvent(
  id: string,
  ev: { status: ShipmentStatus; title: string; description?: string; location?: string; at: string; notify: boolean },
  actor: SessionUser,
) {
  const at = new Date(ev.at).toISOString();
  if (new Date(at).getTime() > Date.now() + 10 * 60_000) throw new ActionError("An update can't be dated in the future.");
  const located = resolvePlaceText(ev.location);
  const ref = col().doc(id);
  const evRef = ref.collection("events").doc();
  const s = await adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError("Shipment not found.", "not_found");
    const cur = { id: snap.id, ...snap.data() } as Shipment;
    if (!canMoveTo(cur.status, ev.status)) {
      throw new ActionError(
        cur.status === "cancelled"
          ? "This shipment is cancelled. It can't take further updates."
          : `A shipment that is "${SHIPMENT_STATUS_LABEL[cur.status]}" can't move to "${SHIPMENT_STATUS_LABEL[ev.status]}".`,
        "conflict",
      );
    }
    tx.create(evRef, {
      status: ev.status,
      title: ev.title,
      description: ev.description ?? null,
      location: ev.location ?? null,
      lat: located?.lat ?? null,
      lng: located?.lng ?? null,
      at,
      createdAt: now(),
      createdBy: actor.email,
    });
    // Back-dated events update the timeline but must not roll the "latest update" marker backwards.
    const newest = !cur.lastEventAt || at >= cur.lastEventAt;
    tx.update(ref, {
      status: ev.status,
      updatedAt: now(),
      ...(newest ? { lastEventAt: at, ...(located ? { lastLocation: located } : {}) } : {}),
      ...(ev.status === "delivered" ? { deliveredAt: at } : {}),
      ...(ev.status === "exception" || ev.status === "on_hold" ? { exceptionNote: ev.description || ev.title } : ev.status !== cur.status ? { exceptionNote: null } : {}),
    });
    return cur;
  });
  await audit(actor, "shipment.event", { kind: "shipment", id }, { from: s.status, status: ev.status, title: ev.title, reference: s.reference });

  if (ev.notify && ev.status !== "on_hold") {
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

/**
 * Corrects the wording, place or time of an event already posted. The status of a past event is history and
 * is not editable: a wrong status is fixed by posting a new event. The original text is kept in the audit log.
 */
export async function editEvent(
  id: string,
  eventId: string,
  patch: { title: string; description?: string; location?: string; at: string },
  actor: SessionUser,
) {
  const at = new Date(patch.at).toISOString();
  if (new Date(at).getTime() > Date.now() + 10 * 60_000) throw new ActionError("An update can't be dated in the future.");
  const located = resolvePlaceText(patch.location);
  const ref = col().doc(id);
  const evRef = ref.collection("events").doc(eventId);
  const before = await adminDb().runTransaction(async (tx) => {
    const [ss, es] = await Promise.all([tx.get(ref), tx.get(evRef)]);
    if (!ss.exists || !es.exists) throw new ActionError("That update no longer exists.", "not_found");
    const old = es.data() as ShipmentEvent;
    tx.update(evRef, {
      title: patch.title,
      description: patch.description ?? null,
      location: patch.location ?? null,
      lat: located?.lat ?? null,
      lng: located?.lng ?? null,
      at,
      editedAt: now(),
      editedBy: actor.email,
    });
    tx.update(ref, { updatedAt: now() });
    return { title: old.title, description: old.description ?? null, location: old.location ?? null, at: old.at };
  });
  await audit(actor, "shipment.event_edit", { kind: "shipment", id }, { eventId, before, after: { ...patch, at } });
}

/** "Gilles Awo" → "Gilles A."; keeps a name recognisable to its owner without publishing it in full. */
export function maskName(name: string | null | undefined) {
  const w = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!w.length) return null;
  return w.length === 1 ? w[0] : `${w[0]} ${w[w.length - 1][0].toUpperCase()}.`;
}

/**
 * Public tracking view. Anyone holding the tracking number sees it, so it carries only what a waybill would
 * show: places to city level, shortened names, package counts and measures, public handling and transport
 * references, and the tracking events. Never addresses, emails, phones, cargo contents, notes, documents,
 * staff identities or audit records.
 */
export async function trackPublic(tn: string) {
  const snap = await col().where("trackingNumber", "==", tn).limit(1).get();
  if (snap.empty) return null;
  const d = snap.docs[0];
  const s = { id: d.id, ...d.data() } as Shipment;
  const events = await getEvents(s.id);
  const place = (p: Shipment["origin"]) => ({ city: p.city, countryName: p.countryName, countryCode: p.countryCode, lat: p.lat ?? null, lng: p.lng ?? null });
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  const t = s.transport ?? {};
  // Events posted before coordinates were stored: resolve their "City, Country" text against the offline city
  // dataset. Text that doesn't match a known city stays unmapped; nothing is guessed.
  const located = events.map((e) => {
    const has = typeof e.lat === "number" && typeof e.lng === "number";
    const r = has ? null : resolvePlaceText(e.location);
    return { id: e.id, status: e.status, title: e.title, description: e.description ?? null, location: e.location ?? null, lat: has ? e.lat! : r?.lat ?? null, lng: has ? e.lng! : r?.lng ?? null, at: e.at };
  });
  // Events come newest first, so the first located one is the latest known position.
  const latest = located.find((e) => e.lat != null && e.lng != null);
  const newestLocated = latest ? { label: latest.location ?? "", lat: latest.lat!, lng: latest.lng! } : null;
  return {
    trackingNumber: s.trackingNumber,
    reference: s.reference,
    status: s.status,
    mode: s.mode,
    shipmentType: s.shipmentType,
    createdAt: s.createdAt,
    origin: place(s.origin),
    destination: place(s.destination),
    sender: maskName(s.customerName),
    recipient: maskName(s.recipient?.name),
    cargo: { quantity: num(s.cargo?.quantity), weightKg: num(s.cargo?.weightKg), lengthCm: num(s.cargo?.lengthCm), widthCm: num(s.cargo?.widthCm), heightCm: num(s.cargo?.heightCm) },
    handling: (s.handling ?? []).filter((h) => (HANDLING as readonly string[]).includes(h)),
    transport: { carrier: t.carrier || null, voyage: t.voyage || null, container: t.container || null, waybill: t.waybill || null },
    estimatedDelivery: s.estimatedDelivery ?? null,
    deliveredAt: s.deliveredAt ?? null,
    exceptionNote: s.status === "exception" || s.status === "on_hold" ? s.exceptionNote ?? null : null,
    updatedAt: s.updatedAt,
    lastLocation: s.lastLocation ?? newestLocated,
    events: located,
  };
}
export type PublicTracking = NonNullable<Awaited<ReturnType<typeof trackPublic>>>;
