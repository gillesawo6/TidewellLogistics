import "server-only";
import crypto from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { enqueueEmail, notifyAdmins, siteUrl } from "@/lib/email/queue";
import { MODE_LABEL, type Quotation, type Quote, type RateCard, type Shipment, type StoredFile } from "@/lib/domain";
import type { QuoteRequestInput } from "@/lib/validation";
import { fmtDate, fmtMoney, placeLabel } from "@/lib/site";
import { can } from "@/lib/rbac";
import { ActionError, type SessionUser } from "./auth";
import { audit } from "./audit";
import { nextReference, token } from "./ids";
import { getProfile } from "./notify";
import { createShipment } from "./shipments";

const col = () => adminDb().collection("quotes");
const now = () => new Date().toISOString();

export const route = (q: Pick<Quote, "origin" | "destination">) => `${placeLabel(q.origin)} → ${placeLabel(q.destination)}`;
const cargoLine = (q: Pick<Quote, "cargo">) => `${q.cargo.quantity} × ${q.cargo.description.slice(0, 60)}, ${q.cargo.weightKg} kg`;
/** Customers have no accounts: every quotation is opened through its private link. */
export const quoteLink = (q: Pick<Quote, "id" | "accessToken">) => `${siteUrl()}/quote/view/${q.id}?t=${q.accessToken}`;

export async function createQuote(input: QuoteRequestInput, documents: StoredFile[], session: SessionUser | null, id: string) {
  const reference = await nextReference("quotes", "QT");
  const q: Omit<Quote, "id"> = {
    reference,
    customerUid: null, // legacy field from customer accounts; requests are always guest requests now
    accessToken: token(),
    contact: input.contact,
    shipmentType: input.shipmentType,
    mode: input.mode,
    origin: input.origin,
    destination: input.destination,
    pickupAddress: input.pickupAddress,
    deliveryAddress: input.deliveryAddress,
    cargo: input.cargo,
    instructions: input.instructions,
    documents,
    status: "submitted",
    createdAt: now(),
    updatedAt: now(),
  };
  await col().doc(id).set(q);
  const full = { id, ...q } as Quote;
  const data = { reference, name: q.contact.name, route: route(full), mode: MODE_LABEL[q.mode], cargo: cargoLine(full), link: quoteLink(full) };
  await enqueueEmail({ key: `quote:${id}:received`, template: "quote_received", to: q.contact.email, data, related: { kind: "quote", id } });
  await notifyAdmins(`quote:${id}:admin-new`, "admin_new_quote", { ...data, id, company: q.contact.company, contact: `${q.contact.email} · ${q.contact.phone}` }, { kind: "quote", id });
  return full;
}

export const newQuoteId = () => col().doc().id;

export async function getQuote(id: string) {
  const s = await col().doc(id).get();
  return s.exists ? ({ id: s.id, ...s.data() } as Quote) : null;
}

const safeEq = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** A quote is visible to staff with quotes.view, or to whoever holds its private access link. */
export async function getQuoteForViewer(id: string, viewer: { session: SessionUser | null; token?: string | null }) {
  const q = await getQuote(id);
  if (!q) return null;
  const s = viewer.session;
  if (s && can(s.profile.role, "quotes.view")) return q;
  if (viewer.token && safeEq(viewer.token, q.accessToken)) return q;
  return null;
}

export async function setQuoteStatus(id: string, status: Quote["status"], actor: SessionUser) {
  await col().doc(id).update({ status, updatedAt: now() });
  await audit(actor, "quote.status", { kind: "quote", id }, { status });
}

export async function sendQuotation(id: string, input: Omit<Quotation, "total" | "sentAt" | "sentBy">, actor: SessionUser) {
  const q = await getQuote(id);
  if (!q) throw new ActionError("Quote not found.", "not_found");
  if (["accepted", "booked", "cancelled"].includes(q.status)) throw new ActionError(`This quote is ${q.status}; it can't be re-priced.`, "conflict");
  const total = Math.round(input.lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  const quotation: Quotation = { ...input, total, sentAt: now(), sentBy: actor.email };
  await col().doc(id).update({ quotation, status: "quoted", updatedAt: now() });
  const version = crypto.createHash("sha1").update(JSON.stringify(quotation.lines) + quotation.validUntil + quotation.currency).digest("hex").slice(0, 10);
  await enqueueEmail({
    key: `quote:${id}:quotation:${version}`,
    template: "quotation_sent",
    to: q.contact.email,
    data: { reference: q.reference, route: route(q), total: fmtMoney(total, quotation.currency), validUntil: fmtDate(quotation.validUntil), link: quoteLink(q) },
    related: { kind: "quote", id },
  });
  await audit(actor, "quote.send_quotation", { kind: "quote", id }, { total, currency: quotation.currency, lines: quotation.lines.length });
}

export async function decideQuote(id: string, decision: "accepted" | "declined", viewer: { session: SessionUser | null; token?: string | null }, reason?: string) {
  const q = await getQuoteForViewer(id, viewer);
  if (!q) throw new ActionError("Quote not found.", "not_found");
  const staff = viewer.session && can(viewer.session.profile.role, "quotes.price");
  const owner = !!viewer.token && safeEq(viewer.token, q.accessToken);
  if (!owner && !staff) throw new ActionError("Only the customer can accept or decline this quotation.", "forbidden");
  if (q.status !== "quoted") throw new ActionError("This quotation is not awaiting a decision.", "conflict");
  if (q.quotation && q.quotation.validUntil < new Date().toISOString().slice(0, 10)) {
    await col().doc(id).update({ status: "expired", updatedAt: now() });
    throw new ActionError("This quotation has expired. Request a new one and we'll re-price it.", "conflict");
  }
  await col().doc(id).update({ status: decision, decisionAt: now(), decisionReason: reason?.slice(0, 500) ?? null, updatedAt: now() });
  const data = { reference: q.reference, route: route(q), total: q.quotation ? fmtMoney(q.quotation.total, q.quotation.currency) : "—", link: quoteLink(q) };
  await enqueueEmail({ key: `quote:${id}:${decision}`, template: decision === "accepted" ? "quote_accepted" : "quote_declined", to: q.contact.email, data, related: { kind: "quote", id } });
  await notifyAdmins(`quote:${id}:admin-${decision}`, "admin_quote_decision", { ...data, id, name: q.contact.name, decision, reason }, { kind: "quote", id });
  await audit(viewer.session, `quote.${decision}`, { kind: "quote", id }, { via: owner ? "link" : "staff" });
  return { ...q, status: decision } as Quote;
}

/** Accepted quote → shipment booking with a reference and tracking number. The customer (by private link) or staff with quotes.convert. */
export async function convertToShipment(id: string, viewer: { session: SessionUser | null; token?: string | null }): Promise<Shipment> {
  const db = adminDb();
  const q = await getQuoteForViewer(id, viewer);
  if (!q) throw new ActionError("Quote not found.", "not_found");
  const staff = viewer.session && can(viewer.session.profile.role, "quotes.convert");
  const owner = !!viewer.token && safeEq(viewer.token, q.accessToken);
  if (!owner && !staff) throw new ActionError("You can't book this quotation.", "forbidden");

  // Lock the quote so two clicks can't create two shipments.
  const lock = await db.runTransaction(async (tx) => {
    const ref = col().doc(id);
    const snap = await tx.get(ref);
    const cur = snap.data() as Quote;
    if (cur.shipmentId) return { existing: cur.shipmentId };
    if (cur.status !== "accepted") throw new ActionError("Only accepted quotations can be booked.", "conflict");
    tx.update(ref, { status: "booked", updatedAt: now(), bookingStartedAt: now() });
    return { existing: null };
  });
  if (lock.existing) {
    const s = await db.collection("shipments").doc(lock.existing).get();
    return { id: s.id, ...s.data() } as Shipment;
  }

  const profile = await getProfile(q.customerUid);
  const shipment = await createShipment(
    {
      customerUid: q.customerUid,
      customerEmail: profile?.email ?? q.contact.email,
      customerName: q.contact.name,
      quoteId: q.id,
      mode: q.mode,
      shipmentType: q.shipmentType,
      origin: { ...q.origin, address: q.pickupAddress },
      destination: { ...q.destination, address: q.deliveryAddress },
      pickupAddress: q.pickupAddress,
      deliveryAddress: q.deliveryAddress,
      cargo: q.cargo,
      documents: [],
      estimatedDelivery: null,
    },
    viewer.session,
    { bookingFromQuote: q.reference },
  );
  await col().doc(id).update({ shipmentId: shipment.id, updatedAt: now() });
  return shipment;
}

/** Prices a quote from the active rate card for its mode. Returns editable lines; never invents a rate. */
export function priceFromRateCard(q: Quote, r: RateCard) {
  const { lengthCm: l, widthCm: w, heightCm: h, quantity, weightKg } = q.cargo;
  const volumetric = l && w && h ? (l * w * h * quantity) / r.volumetricDivisor : 0;
  const chargeable = Math.max(weightKg, volumetric);
  const freight = Math.max(r.minCharge, Math.round(chargeable * r.perKg * 100) / 100);
  const lines = [
    ...(r.baseFee ? [{ label: "Booking and documentation", amount: r.baseFee }] : []),
    { label: `${MODE_LABEL[q.mode]} — ${chargeable.toFixed(1)} kg chargeable${volumetric > weightKg ? " (volumetric)" : ""} × ${r.perKg} ${r.currency}/kg`, amount: freight },
    ...(r.fuelSurchargePct ? [{ label: `Fuel surcharge ${r.fuelSurchargePct}%`, amount: Math.round(freight * r.fuelSurchargePct) / 100 }] : []),
    ...(r.handlingFee ? [{ label: "Handling", amount: r.handlingFee }] : []),
  ];
  return { currency: r.currency, lines, chargeableKg: Math.round(chargeable * 10) / 10, volumetricKg: Math.round(volumetric * 10) / 10 };
}
