"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { ActionError, assertPerm } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { invalidateContent } from "@/lib/server/content";
import { retryEmail } from "@/lib/email/queue";
import { convertToShipment, getQuote, priceFromRateCard, sendQuotation, setQuoteStatus } from "@/lib/server/quotes";
import { addEvent, createShipment, getShipment } from "@/lib/server/shipments";
import { FileRejected, saveUpload } from "@/lib/server/files";
import { resolveCity } from "@/lib/server/locations";
import { MODES, SHIPMENT_TYPES, type RateCard, type Service, type SiteSettings } from "@/lib/domain";
import { cargoSchema, fieldErrors, placeSchema, quotationSchema, rateCardSchema, shipmentEventSchema } from "@/lib/validation";
import type { FormState } from "@/lib/form-state";

const fail = (e: unknown): FormState => {
  if (e instanceof z.ZodError) return { error: "Check the highlighted fields.", fields: fieldErrors(e) };
  if (e instanceof ActionError || e instanceof FileRejected) return { error: e.message };
  console.error("[admin action]", e);
  return { error: "Something went wrong. Nothing was saved." };
};
const json = (fd: FormData, k: string) => JSON.parse(String(fd.get(k) ?? "null"));

/* ───────── Quotes ───────── */

export async function quoteStatusAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("quotes.price");
    const id = String(fd.get("id"));
    const status = z.enum(["in_review", "cancelled", "submitted"]).parse(fd.get("status"));
    await setQuoteStatus(id, status, actor);
    revalidatePath(`/admin/quotes/${id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function sendQuotationAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("quotes.price");
    const id = String(fd.get("id"));
    const input = quotationSchema.parse(json(fd, "quotation"));
    await sendQuotation(id, input, actor);
    revalidatePath(`/admin/quotes/${id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function rateCardEstimate(quoteId: string) {
  await assertPerm("quotes.price");
  const q = await getQuote(quoteId);
  if (!q) return { error: "Quote not found" };
  const r = await adminDb().collection("rateCards").doc(q.mode).get();
  if (!r.exists || !(r.data() as RateCard).active) return { error: `No active rate card for this mode. Set one up under Rate cards first.` };
  return priceFromRateCard(q, r.data() as RateCard);
}

export async function convertQuoteAction(_: FormState, fd: FormData): Promise<FormState> {
  let shipmentId = "";
  try {
    const actor = await assertPerm("quotes.convert");
    const id = String(fd.get("id"));
    const q = await getQuote(id);
    if (q?.status === "quoted") throw new ActionError("The customer hasn't accepted this quotation yet.", "conflict");
    const s = await convertToShipment(id, { session: actor });
    shipmentId = s.id;
  } catch (e) {
    return fail(e);
  }
  redirect(`/admin/shipments/${shipmentId}`);
}

/** Staff can record a customer's acceptance received by phone or email (audited). */
export async function recordAcceptanceAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("quotes.convert");
    const id = String(fd.get("id"));
    const note = z.string().trim().min(5, "Say how the customer accepted (e.g. email of 3 May)").max(300).parse(fd.get("note"));
    const q = await getQuote(id);
    if (!q || q.status !== "quoted") throw new ActionError("Only a sent quotation can be marked accepted.", "conflict");
    await adminDb().collection("quotes").doc(id).update({ status: "accepted", decisionAt: new Date().toISOString(), decisionReason: `Recorded by staff: ${note}`, updatedAt: new Date().toISOString() });
    await audit(actor, "quote.accept_on_behalf", { kind: "quote", id }, { note });
    revalidatePath(`/admin/quotes/${id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* ───────── Shipments ───────── */

const newShipmentSchema = z.object({
  customerEmail: z.string().trim().toLowerCase().email("Enter the customer's email"),
  customerName: z.string().trim().min(2, "Enter the customer's name").max(120),
  mode: z.enum(MODES),
  shipmentType: z.enum(SHIPMENT_TYPES),
  origin: placeSchema,
  destination: placeSchema,
  pickupAddress: z.string().trim().max(400).optional(),
  deliveryAddress: z.string().trim().max(400).optional(),
  cargo: cargoSchema,
  estimatedDelivery: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
});

export async function createShipmentAction(_: FormState, fd: FormData): Promise<FormState> {
  let id = "";
  try {
    const actor = await assertPerm("shipments.create");
    const input = newShipmentSchema.parse(json(fd, "payload"));
    for (const p of [input.origin, input.destination]) {
      if (!p.manual) {
        const c = resolveCity(p.countryCode, p.city);
        if (!c) throw new ActionError(`${p.city} isn't a city in ${p.countryName}.`);
        p.lat = c.lat;
        p.lng = c.lng;
      }
    }
    const existing = await adminDb().collection("users").where("email", "==", input.customerEmail).limit(1).get();
    const s = await createShipment(
      {
        customerUid: existing.empty ? null : existing.docs[0].id,
        customerEmail: input.customerEmail,
        customerName: input.customerName,
        quoteId: null,
        mode: input.mode,
        shipmentType: input.shipmentType,
        origin: { ...input.origin, address: input.pickupAddress },
        destination: { ...input.destination, address: input.deliveryAddress },
        pickupAddress: input.pickupAddress,
        deliveryAddress: input.deliveryAddress,
        cargo: input.cargo,
        documents: [],
        estimatedDelivery: input.estimatedDelivery || null,
      },
      actor,
    );
    id = s.id;
  } catch (e) {
    return fail(e);
  }
  redirect(`/admin/shipments/${id}`);
}

export async function addEventAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("shipments.update");
    const id = String(fd.get("id"));
    const ev = shipmentEventSchema.parse({
      status: fd.get("status"), title: fd.get("title"), description: fd.get("description") || undefined, location: fd.get("location") || undefined, at: fd.get("at"), notify: fd.get("notify") === "on",
    });
    await addEvent(id, ev, actor);
    revalidatePath(`/admin/shipments/${id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateShipmentAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("shipments.update");
    const id = String(fd.get("id"));
    const v = z
      .object({
        estimatedDelivery: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")),
        deliveryAddress: z.string().trim().max(400),
        pickupAddress: z.string().trim().max(400),
        customerEmail: z.string().trim().toLowerCase().email("Enter a valid email"),
      })
      .parse({ estimatedDelivery: fd.get("estimatedDelivery") ?? "", deliveryAddress: fd.get("deliveryAddress") ?? "", pickupAddress: fd.get("pickupAddress") ?? "", customerEmail: fd.get("customerEmail") });
    const s = await getShipment(id);
    if (!s) throw new ActionError("Shipment not found.", "not_found");
    let customerUid = s.customerUid;
    if (v.customerEmail !== s.customerEmail) {
      const u = await adminDb().collection("users").where("email", "==", v.customerEmail).limit(1).get();
      customerUid = u.empty ? null : u.docs[0].id;
    }
    await adminDb().collection("shipments").doc(id).update({
      estimatedDelivery: v.estimatedDelivery || null, deliveryAddress: v.deliveryAddress, pickupAddress: v.pickupAddress, customerEmail: v.customerEmail, customerUid, updatedAt: new Date().toISOString(),
    });
    await audit(actor, "shipment.update", { kind: "shipment", id }, { ...v, customerUid });
    revalidatePath(`/admin/shipments/${id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function uploadShipmentDocAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("shipments.update");
    const id = String(fd.get("id"));
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) throw new ActionError("Choose a file to upload.");
    const internal = fd.get("internal") === "on";
    const stored = await saveUpload(file, `shipments/${id}`, actor.email);
    const ref = adminDb().collection("shipments").doc(id);
    await adminDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new ActionError("Shipment not found.", "not_found");
      tx.update(ref, { documents: [...(snap.get("documents") ?? []), { ...stored, internal }], updatedAt: new Date().toISOString() });
    });
    await audit(actor, "shipment.document", { kind: "shipment", id }, { name: stored.name, internal });
    revalidatePath(`/admin/shipments/${id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function addNoteAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("shipments.update");
    const kind = z.enum(["shipments", "quotes"]).parse(fd.get("kind") ?? "shipments");
    const id = String(fd.get("id"));
    const body = z.string().trim().min(2, "Write a note").max(2000).parse(fd.get("body"));
    await adminDb().collection(kind).doc(id).collection("notes").add({ body, by: actor.email, at: new Date().toISOString() });
    revalidatePath(`/admin/${kind}/${id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* ───────── Rates ───────── */

export async function saveRateCardAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("rates.manage");
    const r = rateCardSchema.parse({ ...Object.fromEntries(fd), active: fd.get("active") === "on" });
    await adminDb().collection("rateCards").doc(r.mode).set({ ...r, updatedAt: new Date().toISOString(), updatedBy: actor.email });
    await audit(actor, "rates.save", { kind: "rateCard", id: r.mode }, r);
    revalidatePath("/admin/rates");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* ───────── Content ───────── */

const settingsSchema = z.object({
  companyName: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(200),
  intro: z.string().trim().max(1200),
  mission: z.string().trim().max(600),
  vision: z.string().trim().max(600),
  values: z.array(z.object({ title: z.string().trim().min(1).max(80), body: z.string().trim().max(300) })).max(8),
  emails: z.array(z.object({ label: z.string().trim().min(1).max(60), address: z.string().trim().email() })).max(6),
  phones: z.array(z.object({ label: z.string().trim().min(1).max(60), number: z.string().trim().regex(/^\+?[0-9 ()-]{6,24}$/, "Phone numbers: digits with country code") })).max(6),
  whatsapp: z.object({ enabled: z.boolean(), number: z.string().trim().regex(/^(\+?[0-9 ]{8,20})?$/, "WhatsApp number: international format, e.g. +237 6…"), message: z.string().trim().max(300) }),
  offices: z.array(z.object({ name: z.string().trim().min(1).max(80), street: z.string().trim().max(120), city: z.string().trim().max(80), country: z.string().trim().max(80), lat: z.number().nullable().optional(), lng: z.number().nullable().optional() })).max(10),
  hours: z.array(z.object({ days: z.string().trim().min(1).max(60), time: z.string().trim().max(60) })).max(8),
  social: z.array(z.object({ label: z.string().trim().min(1).max(40), url: z.string().trim().url() })).max(8),
  announcement: z.object({ enabled: z.boolean(), text: z.string().trim().max(200), href: z.string().trim().max(300).optional() }),
  stats: z.array(z.object({ label: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(20) })).max(6),
  notifyEmails: z.array(z.string().trim().email()).max(10),
});

export async function saveSettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("content.manage");
    const s = settingsSchema.parse(json(fd, "settings")) as SiteSettings;
    if (s.whatsapp.enabled && !s.whatsapp.number.replace(/\D/g, "")) throw new ActionError("Add a WhatsApp number before switching the button on.");
    await adminDb().collection("content").doc("settings").set({ ...s, updatedAt: new Date().toISOString() });
    invalidateContent();
    await audit(actor, "content.settings", { kind: "content", id: "settings" });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const serviceSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]{2,60}$/, "Lowercase letters, digits and dashes"),
  title: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(10).max(240),
  body: z.string().trim().min(20).max(4000),
  benefits: z.array(z.string().trim().min(1).max(160)).max(8),
  process: z.array(z.string().trim().min(1).max(160)).max(10),
  image: z.string().trim().regex(/^\/photos\/[a-z0-9-]+\.jpg$/),
  imageAlt: z.string().trim().min(5).max(200),
  mode: z.enum(MODES).nullable(),
  order: z.coerce.number().int().min(0).max(999),
  published: z.boolean(),
});

export async function saveServiceAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("content.manage");
    const s = serviceSchema.parse(json(fd, "service")) as Service;
    const original = String(fd.get("original") ?? "");
    const db = adminDb();
    // First edit copies the built-in services into Firestore so the list stays complete.
    const existing = await db.collection("services").limit(1).get();
    if (existing.empty) {
      const { DEFAULT_SERVICES } = await import("@/lib/defaults");
      const batch = db.batch();
      DEFAULT_SERVICES.forEach(({ slug, ...rest }) => batch.set(db.collection("services").doc(slug), rest));
      await batch.commit();
    }
    if (original && original !== s.slug) await db.collection("services").doc(original).delete();
    const { slug, ...rest } = s;
    await db.collection("services").doc(slug).set({ ...rest, updatedAt: new Date().toISOString() });
    invalidateContent();
    await audit(actor, "content.service", { kind: "service", id: slug });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveListAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("content.manage");
    const kind = z.enum(["faqs", "testimonials"]).parse(fd.get("kind"));
    const items = json(fd, "items") as unknown[];
    const schema =
      kind === "faqs"
        ? z.array(z.object({ id: z.string().optional(), question: z.string().trim().min(3).max(200), answer: z.string().trim().min(3).max(2000) }))
        : z.array(z.object({ id: z.string().optional(), quote: z.string().trim().min(10).max(600), name: z.string().trim().min(2).max(80), company: z.string().trim().max(80).optional(), published: z.boolean() }));
    const parsed = schema.parse(items);
    const db = adminDb();
    const old = await db.collection(kind).get();
    const batch = db.batch();
    old.docs.forEach((d) => batch.delete(d.ref));
    parsed.forEach((it, i) => {
      const { id, ...rest } = it as { id?: string };
      batch.set(db.collection(kind).doc(id || db.collection(kind).doc().id), { ...rest, order: i });
    });
    await batch.commit();
    invalidateContent();
    await audit(actor, `content.${kind}`, { kind: "content", id: kind }, { count: parsed.length });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveLegalAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("content.manage");
    const slug = z.enum(["privacy", "terms"]).parse(fd.get("slug"));
    const title = z.string().trim().min(2).max(100).parse(fd.get("title"));
    const body = z.string().trim().min(20).max(30000).parse(fd.get("body"));
    await adminDb().collection("legal").doc(slug).set({ title, body, updatedAt: new Date().toISOString() });
    invalidateContent();
    await audit(actor, "content.legal", { kind: "legal", id: slug });
    revalidatePath(`/legal/${slug}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* ───────── Email & messages ───────── */

export async function retryEmailAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("emails.retry");
    const id = String(fd.get("id"));
    const status = await retryEmail(id);
    await audit(actor, "email.retry", { kind: "email", id }, { status });
    revalidatePath("/admin/emails");
    return status === "failed" ? { error: "Retried, and it failed again. See the error on the message." } : { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function messageStatusAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const actor = await assertPerm("messages.view");
    const id = String(fd.get("id"));
    const status = z.enum(["new", "handled"]).parse(fd.get("status"));
    await adminDb().collection("messages").doc(id).update({ status, handledBy: actor.email, handledAt: new Date().toISOString() });
    revalidatePath("/admin/messages");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
