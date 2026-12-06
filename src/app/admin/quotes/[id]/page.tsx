import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { PageTitle } from "@/components/app/AppShell";
import { QuoteChip } from "@/components/ui/Status";
import { StaticRouteMap } from "@/components/map/MapClient";
import { QuotationBuilder } from "@/components/admin/QuotationBuilder";
import { ButtonAction, NoteForm, RecordAcceptance } from "@/components/admin/SmallForms";
import { requireStaffPage } from "@/lib/server/auth";
import { getQuote } from "@/lib/server/quotes";
import { adminDb } from "@/lib/firebase/admin";
import { can } from "@/lib/rbac";
import { MODE_LABEL, SHIPMENT_TYPE_LABEL } from "@/lib/domain";
import { fmtDate, fmtDateTime } from "@/lib/site";
import { addNoteAction, convertQuoteAction, quoteStatusAction, recordAcceptanceAction } from "../../actions";
import type { MapPoint } from "@/components/map/RouteMap";

export default async function AdminQuote({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaffPage("quotes.view");
  const { id } = await params;
  const q = await getQuote(id);
  if (!q) notFound();
  const [notes, emails] = await Promise.all([
    adminDb().collection("quotes").doc(id).collection("notes").orderBy("at", "desc").get(),
    adminDb().collection("emails").where("related.id", "==", id).limit(30).get(),
  ]);
  const canPrice = can(s.profile.role, "quotes.price");
  const canConvert = can(s.profile.role, "quotes.convert");
  const pts: MapPoint[] = [];
  if (q.origin.lat != null && q.origin.lng != null) pts.push({ lat: q.origin.lat, lng: q.origin.lng, label: q.origin.city, kind: "origin" });
  if (q.destination.lat != null && q.destination.lng != null) pts.push({ lat: q.destination.lat, lng: q.destination.lng, label: q.destination.city, kind: "destination" });
  const volKg = q.cargo.lengthCm && q.cargo.widthCm && q.cargo.heightCm ? (q.cargo.lengthCm * q.cargo.widthCm * q.cargo.heightCm * q.cargo.quantity) / 1e6 : null;

  return (
    <>
      <Link href="/admin/quotes" className="link-u text-sm text-muted">← Quote requests</Link>
      <div className="mt-3">
        <PageTitle title={`${q.origin.city} → ${q.destination.city}`} lead={<span className="t-mono">{q.reference} · received {fmtDateTime(q.createdAt)}</span>} actions={<QuoteChip status={q.status} />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="font-semibold">Request</h2>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {[
                ["Method", MODE_LABEL[q.mode]], ["Type", SHIPMENT_TYPE_LABEL[q.shipmentType]],
                ["From", `${q.origin.city}, ${q.origin.countryName}${q.origin.manual ? " (typed by customer)" : ""}`],
                ["To", `${q.destination.city}, ${q.destination.countryName}${q.destination.manual ? " (typed by customer)" : ""}`],
                ["Pickup address", q.pickupAddress], ["Delivery address", q.deliveryAddress],
                ["Cargo", `${q.cargo.quantity} × ${q.cargo.description}`], ["Weight", `${q.cargo.weightKg} kg`],
                ["Dimensions (each)", q.cargo.lengthCm ? `${q.cargo.lengthCm} × ${q.cargo.widthCm} × ${q.cargo.heightCm} cm` : "Not given"],
                ["Total volume", volKg ? `${volKg.toFixed(3)} m³` : "—"],
              ].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="mt-0.5 font-medium break-words">{v}</dd></div>)}
            </dl>
            {q.instructions && <p className="mt-4 whitespace-pre-line rounded-xl bg-surface-2/60 p-3 text-sm">{q.instructions}</p>}
            {q.documents.length > 0 && (
              <ul className="mt-4 divide-y divide-line border-t border-line">
                {q.documents.map((d) => (
                  <li key={d.path} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="truncate">{d.name}</span>
                    <a className="btn btn-secondary btn-sm" href={`/api/files?path=${encodeURIComponent(d.path)}`}><Download className="size-4" aria-hidden /> Download</a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {canPrice && !["accepted", "booked", "cancelled"].includes(q.status) && (
            <section className="card p-6">
              <h2 className="font-semibold">{q.quotation ? "Revise quotation" : "Prepare quotation"}</h2>
              <p className="t-small mb-5 mt-1">Charges are emailed to {q.contact.email} with a link to accept or decline.</p>
              <QuotationBuilder id={q.id} existing={q.quotation} resend={!!q.quotation} />
            </section>
          )}

          {q.quotation && (
            <section className="card p-6">
              <h2 className="font-semibold">Quotation sent</h2>
              <p className="t-small mt-1">{fmtDateTime(q.quotation.sentAt)} by {q.quotation.sentBy} · valid until {fmtDate(q.quotation.validUntil)}</p>
              {q.decisionAt && <p className="mt-3 text-sm"><span className="font-medium">Decision:</span> {q.status} on {fmtDateTime(q.decisionAt)}{q.decisionReason ? ` — ${q.decisionReason}` : ""}</p>}
            </section>
          )}

          <section className="card p-6">
            <h2 className="font-semibold">Internal notes</h2>
            <ul className="mb-4 mt-3 space-y-3 text-sm">
              {notes.docs.map((n) => <li key={n.id} className="rounded-xl bg-surface-2/60 p-3"><p className="whitespace-pre-line">{n.get("body")}</p><p className="mt-1 text-xs text-muted">{n.get("by")} · {fmtDateTime(n.get("at"))}</p></li>)}
              {notes.empty && <li className="t-small">No notes yet.</li>}
            </ul>
            <NoteForm action={addNoteAction} id={q.id} kind="quotes" />
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="font-semibold">Customer</h2>
            <p className="mt-3 font-medium">{q.contact.name}{q.contact.company ? ` · ${q.contact.company}` : ""}</p>
            <p className="text-sm"><a className="link-u" href={`mailto:${q.contact.email}`}>{q.contact.email}</a> · <a className="link-u" href={`tel:${q.contact.phone.replace(/\s/g, "")}`}>{q.contact.phone}</a></p>
            <p className="t-small mt-2">The customer opens this quotation through its private link.</p>
          </section>

          {(canPrice || canConvert) && (
            <section className="card space-y-4 p-6">
              <h2 className="font-semibold">Actions</h2>
              {canPrice && q.status === "submitted" && <ButtonAction action={quoteStatusAction} fields={{ id: q.id, status: "in_review" }} label="Mark as in review" success="Marked in review." />}
              {canConvert && q.status === "quoted" && <RecordAcceptance action={recordAcceptanceAction} id={q.id} />}
              {canConvert && q.status === "accepted" && <ButtonAction action={convertQuoteAction} fields={{ id: q.id }} label="Convert to shipment" className="btn btn-accent" pending="Booking…" />}
              {q.shipmentId && <Link href={`/admin/shipments/${q.shipmentId}`} className="btn btn-primary btn-sm">Open shipment</Link>}
              {canPrice && !["booked", "cancelled", "accepted"].includes(q.status) && <ButtonAction action={quoteStatusAction} fields={{ id: q.id, status: "cancelled" }} label="Cancel request" className="btn btn-ghost btn-sm text-danger" confirm="Cancel this quote request? The customer is not emailed." />}
            </section>
          )}

          {pts.length > 0 && <StaticRouteMap points={pts} mode={q.mode} className="h-[320px]" />}

          <section className="card p-6">
            <h2 className="font-semibold">Emails</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {emails.docs.map((e) => <li key={e.id} className="flex justify-between gap-3"><span className="truncate">{e.get("subject")}</span><span className="shrink-0 text-muted">{e.get("status")}</span></li>)}
              {emails.empty && <li className="t-small">None yet.</li>}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
