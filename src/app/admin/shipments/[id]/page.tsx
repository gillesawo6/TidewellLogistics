import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { PageTitle } from "@/components/app/AppShell";
import { ShipmentChip } from "@/components/ui/Status";
import { ProgressRail, Timeline } from "@/components/ui/Timeline";
import { StaticRouteMap } from "@/components/map/MapClient";
import { DetailsForm, EventForm, UploadForm } from "@/components/admin/ShipmentForms";
import { NoteForm } from "@/components/admin/SmallForms";
import { requireStaffPage, hasPerm } from "@/lib/server/auth";
import { getEvents, getShipment } from "@/lib/server/shipments";
import { adminDb } from "@/lib/firebase/admin";
import { MODE_LABEL, SHIPMENT_TYPE_LABEL } from "@/lib/domain";
import { fmtDateTime, placeLabel } from "@/lib/site";
import { addNoteAction } from "../../actions";
import type { MapPoint } from "@/components/map/RouteMap";

export default async function AdminShipment({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaffPage("shipments.view");
  const { id } = await params;
  const sh = await getShipment(id);
  if (!sh) notFound();
  const [events, notes] = await Promise.all([getEvents(id), adminDb().collection("shipments").doc(id).collection("notes").orderBy("at", "desc").get()]);
  const canUpdate = hasPerm(s, "shipments.update");
  const pts: MapPoint[] = [];
  if (sh.origin.lat != null && sh.origin.lng != null) pts.push({ lat: sh.origin.lat, lng: sh.origin.lng, label: sh.origin.city, kind: "origin" });
  if (sh.destination.lat != null && sh.destination.lng != null) pts.push({ lat: sh.destination.lat, lng: sh.destination.lng, label: sh.destination.city, kind: "destination" });
  return (
    <>
      <Link href="/admin/shipments" className="link-u text-sm text-muted">← Shipments</Link>
      <div className="mt-3">
        <PageTitle
          title={`${sh.origin.city} → ${sh.destination.city}`}
          lead={<span className="t-mono">{sh.trackingNumber} · {sh.reference}</span>}
          actions={<><ShipmentChip status={sh.status} /><Link href={`/track?n=${sh.trackingNumber}`} className="btn btn-secondary btn-sm" target="_blank">Public tracking</Link></>}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <section className="card p-6">
            <ProgressRail status={sh.status} />
            {sh.status === "exception" && sh.exceptionNote && <p className="mt-5 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{sh.exceptionNote}</p>}
            <dl className="mt-6 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              {[
                ["Customer", `${sh.customerName}`], ["Email", sh.customerEmail],
                ["Method", MODE_LABEL[sh.mode]], ["Type", SHIPMENT_TYPE_LABEL[sh.shipmentType]], ["Cargo", `${sh.cargo.quantity} × ${sh.cargo.description}, ${sh.cargo.weightKg} kg`],
                ["Origin", placeLabel(sh.origin)], ["Destination", placeLabel(sh.destination)], ["Booked", fmtDateTime(sh.createdAt)],
              ].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="mt-0.5 break-words font-medium">{v}</dd></div>)}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              {sh.quoteId && <Link href={`/admin/quotes/${sh.quoteId}`} className="link-u">Source quotation</Link>}
            </div>
          </section>
          {canUpdate && (
            <section className="card p-6">
              <h2 className="mb-4 font-semibold">Post a tracking update</h2>
              <EventForm id={sh.id} current={sh.status} origin={placeLabel(sh.origin)} destination={placeLabel(sh.destination)} />
            </section>
          )}
          <section className="card p-6">
            <h2 className="mb-5 font-semibold">Milestones</h2>
            <Timeline events={events} />
          </section>
        </div>
        <div className="space-y-6">
          {pts.length > 0 && <StaticRouteMap points={pts} mode={sh.mode} className="h-[300px]" />}
          {canUpdate && (
            <section className="card p-6">
              <h2 className="mb-4 font-semibold">Delivery details</h2>
              <DetailsForm id={sh.id} v={{ estimatedDelivery: sh.estimatedDelivery?.slice(0, 10) ?? "", deliveryAddress: sh.deliveryAddress ?? "", pickupAddress: sh.pickupAddress ?? "", customerEmail: sh.customerEmail }} />
            </section>
          )}
          <section className="card p-6">
            <h2 className="mb-3 font-semibold">Documents</h2>
            <ul className="mb-4 divide-y divide-line">
              {sh.documents.map((d) => (
                <li key={d.path} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0 truncate">{d.name}{(d as { internal?: boolean }).internal && <span className="chip chip-neutral ml-2">Internal</span>}</span>
                  <a className="btn btn-secondary btn-sm" href={`/api/files?path=${encodeURIComponent(d.path)}`}><Download className="size-4" aria-hidden /> Download</a>
                </li>
              ))}
              {sh.documents.length === 0 && <li className="t-small py-2">No documents yet.</li>}
            </ul>
            {canUpdate && <UploadForm id={sh.id} />}
          </section>
          <section className="card p-6">
            <h2 className="font-semibold">Internal notes</h2>
            <ul className="mb-4 mt-3 space-y-3 text-sm">
              {notes.docs.map((n) => <li key={n.id} className="rounded-xl bg-surface-2/60 p-3"><p className="whitespace-pre-line">{n.get("body")}</p><p className="mt-1 text-xs text-muted">{n.get("by")} · {fmtDateTime(n.get("at"))}</p></li>)}
              {notes.empty && <li className="t-small">No notes yet.</li>}
            </ul>
            {canUpdate && <NoteForm action={addNoteAction} id={sh.id} kind="shipments" />}
          </section>
        </div>
      </div>
    </>
  );
}
