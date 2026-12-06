import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { PageTitle } from "@/components/app/AppShell";
import { ShipmentChip } from "@/components/ui/Status";
import { ProgressRail, Timeline } from "@/components/ui/Timeline";
import { StaticRouteMap } from "@/components/map/MapClient";
import { requireUser } from "@/lib/server/auth";
import { getEvents, getShipment } from "@/lib/server/shipments";
import { MODE_LABEL, SHIPMENT_TYPE_LABEL } from "@/lib/domain";
import { fmtDate } from "@/lib/site";
import type { MapPoint } from "@/components/map/RouteMap";

export default async function MyShipment({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/portal/shipments/${id}`);
  const sh = await getShipment(id);
  if (!sh || sh.customerUid !== s.uid) notFound();
  const events = await getEvents(id);
  const docs = sh.documents.filter((d) => !(d as { internal?: boolean }).internal);
  const pts: MapPoint[] = [];
  if (sh.origin.lat != null && sh.origin.lng != null) pts.push({ lat: sh.origin.lat, lng: sh.origin.lng, label: sh.origin.city, kind: "origin" });
  if (sh.destination.lat != null && sh.destination.lng != null) pts.push({ lat: sh.destination.lat, lng: sh.destination.lng, label: sh.destination.city, kind: "destination" });
  return (
    <>
      <Link href="/portal/shipments" className="link-u text-sm text-muted">← All shipments</Link>
      <div className="mt-3">
        <PageTitle title={`${sh.origin.city} → ${sh.destination.city}`} lead={<span className="t-mono">{sh.reference} · {sh.trackingNumber}</span>} actions={<ShipmentChip status={sh.status} />} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <div className="card p-6">
            <ProgressRail status={sh.status} />
            {sh.status === "exception" && sh.exceptionNote && <p className="mt-5 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{sh.exceptionNote}</p>}
            <dl className="mt-6 grid grid-cols-2 gap-5 text-sm sm:grid-cols-3">
              <div><dt className="text-muted">Method</dt><dd className="mt-1 font-medium">{MODE_LABEL[sh.mode]}</dd></div>
              <div><dt className="text-muted">Type</dt><dd className="mt-1 font-medium">{SHIPMENT_TYPE_LABEL[sh.shipmentType]}</dd></div>
              <div><dt className="text-muted">{sh.deliveredAt ? "Delivered" : "Estimated delivery"}</dt><dd className="mt-1 font-medium">{sh.deliveredAt ? fmtDate(sh.deliveredAt) : sh.estimatedDelivery ? fmtDate(sh.estimatedDelivery) : "To be confirmed"}</dd></div>
              <div><dt className="text-muted">Cargo</dt><dd className="mt-1 font-medium">{sh.cargo.quantity} × {sh.cargo.description}</dd></div>
              <div><dt className="text-muted">Weight</dt><dd className="mt-1 font-medium">{sh.cargo.weightKg} kg</dd></div>
              <div><dt className="text-muted">Deliver to</dt><dd className="mt-1 font-medium">{sh.deliveryAddress ?? sh.destination.city}</dd></div>
            </dl>
          </div>
          <div className="card p-6">
            <h2 className="t-eyebrow mb-5">History</h2>
            <Timeline events={events} />
          </div>
          <div className="card p-6">
            <h2 className="t-eyebrow mb-4">Documents</h2>
            {docs.length === 0 ? (
              <p className="t-small">Bills of lading, invoices and proof of delivery appear here when we add them.</p>
            ) : (
              <ul className="divide-y divide-line">
                {docs.map((d) => (
                  <li key={d.path} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0 truncate font-medium">{d.name}</span>
                    <a href={`/api/files?path=${encodeURIComponent(d.path)}`} className="btn btn-secondary btn-sm"><Download className="size-4" aria-hidden /> Download</a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="xl:sticky xl:top-8 xl:self-start">{pts.length > 0 && <StaticRouteMap points={pts} mode={sh.mode} className="h-[360px] xl:h-[520px]" />}</div>
      </div>
    </>
  );
}
