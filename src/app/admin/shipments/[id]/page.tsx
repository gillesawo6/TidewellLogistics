import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Map as MapIcon, ExternalLink } from "lucide-react";
import { PageTitle } from "@/components/app/AppShell";
import { ShipmentChip } from "@/components/ui/Status";
import { ProgressRail } from "@/components/ui/Timeline";
import { StaticRouteMap } from "@/components/map/MapClient";
import { DetailsForm, EditEventForm, EventForm, UploadForm } from "@/components/admin/ShipmentForms";
import { NoteForm } from "@/components/admin/SmallForms";
import { requireStaffPage, hasPerm } from "@/lib/server/auth";
import { getEvents, getShipment } from "@/lib/server/shipments";
import { adminDb } from "@/lib/firebase/admin";
import { MODE_LABEL, SHIPMENT_STATUS_LABEL, SHIPMENT_TYPE_LABEL, STALE_AFTER_HOURS, isOpenStatus } from "@/lib/domain";
import { describeAudit } from "@/lib/activity";
import { fmtDate, fmtDateTime, placeLabel } from "@/lib/site";
import { addNoteAction } from "../../actions";
import type { MapPoint } from "@/components/map/RouteMap";

export default async function AdminShipment({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaffPage("shipments.view");
  const { id } = await params;
  const sh = await getShipment(id);
  if (!sh) notFound();
  const db = adminDb();
  const [events, notes, history] = await Promise.all([
    getEvents(id),
    db.collection("shipments").doc(id).collection("notes").orderBy("at", "desc").get(),
    hasPerm(s, "audit.view") ? db.collection("auditLogs").where("target.id", "==", id).limit(60).get() : Promise.resolve(null),
  ]);
  const canUpdate = hasPerm(s, "shipments.update");

  const pts: MapPoint[] = [];
  if (sh.origin.lat != null && sh.origin.lng != null) pts.push({ lat: sh.origin.lat, lng: sh.origin.lng, label: sh.origin.city, kind: "origin" });
  if (sh.destination.lat != null && sh.destination.lng != null) pts.push({ lat: sh.destination.lat, lng: sh.destination.lng, label: sh.destination.city, kind: "destination" });
  const here = sh.lastLocation;
  if (here && !pts.some((p) => p.lat === here.lat && p.lng === here.lng)) pts.push({ lat: here.lat, lng: here.lng, label: `Last: ${here.label.split(",")[0]}`, kind: "event" });

  const lastAt = sh.lastEventAt ?? events[0]?.at ?? sh.updatedAt;
  const ageH = (Date.now() - new Date(lastAt).getTime()) / 36e5;
  const stale = isOpenStatus(sh.status) && ageH > STALE_AFTER_HOURS;
  const overdue = isOpenStatus(sh.status) && !!sh.estimatedDelivery && sh.estimatedDelivery.slice(0, 10) < new Date().toISOString().slice(0, 10);
  const auditRows = (history?.docs ?? []).map((d) => ({ id: d.id, ...(d.data() as { action: string; actorEmail: string | null; at: string; details: Record<string, unknown> | null }) })).sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <Link href="/admin/shipments" className="link-u text-sm text-muted">← Shipments</Link>
      <div className="mt-3">
        <PageTitle
          title={`${sh.origin.city} → ${sh.destination.city}`}
          lead={<span className="t-mono">{sh.trackingNumber} · {sh.reference}</span>}
          actions={
            <>
              <ShipmentChip status={sh.status} />
              <Link href={`/admin/map?focus=${sh.id}`} className="btn btn-secondary btn-sm"><MapIcon className="size-4" aria-hidden /> On the map</Link>
              <Link href={`/track?n=${sh.trackingNumber}`} className="btn btn-secondary btn-sm" target="_blank"><ExternalLink className="size-4" aria-hidden /> Public tracking</Link>
            </>
          }
        />
      </div>

      {(stale || overdue || sh.status === "exception" || sh.status === "on_hold") && (
        <ul className="mb-6 space-y-2" aria-label="Needs attention">
          {(sh.status === "exception" || sh.status === "on_hold") && <li className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{SHIPMENT_STATUS_LABEL[sh.status]}{sh.exceptionNote ? `: ${sh.exceptionNote}` : ""}</li>}
          {stale && <li className="rounded-2xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">No tracking update for {Math.floor(ageH / 24)} days (last {fmtDateTime(lastAt)}).</li>}
          {overdue && <li className="rounded-2xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">Past its estimated delivery of {fmtDate(sh.estimatedDelivery)}.</li>}
        </ul>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        <div className="space-y-6">
          <section className="card p-6" aria-labelledby="ov-h">
            <h2 id="ov-h" className="sr-only">Overview</h2>
            <ProgressRail status={sh.status} />
            <dl className="mt-6 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
              <Item k="Method" v={MODE_LABEL[sh.mode]} />
              <Item k="Type" v={SHIPMENT_TYPE_LABEL[sh.shipmentType]} />
              <Item k="Booked" v={fmtDateTime(sh.createdAt)} sub={sh.createdBy ? `by ${sh.createdBy}` : undefined} />
              <Item k="Estimated delivery" v={sh.deliveredAt ? `Delivered ${fmtDate(sh.deliveredAt)}` : fmtDate(sh.estimatedDelivery)} />
              <Item k="Last update" v={fmtDateTime(lastAt)} />
              <Item k="Last known location" v={here?.label ?? "Not recorded as a known city"} />
            </dl>
            {sh.quoteId && <Link href={`/admin/quotes/${sh.quoteId}`} className="link-u mt-4 inline-block text-sm">Source quotation</Link>}
          </section>

          <section className="card grid gap-6 p-6 sm:grid-cols-2" aria-label="Sender and recipient">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">Sender</h2>
              <p className="mt-2 font-semibold">{sh.customerName}</p>
              <p className="text-sm"><a className="link-u" href={`mailto:${sh.customerEmail}`}>{sh.customerEmail}</a></p>
              {sh.customerPhone && <p className="text-sm">{sh.customerPhone}</p>}
              <p className="t-small mt-2">{sh.pickupAddress || "No pickup address"}</p>
              <p className="t-small">{placeLabel(sh.origin)}</p>
              <Link href={`/admin/customers/${encodeURIComponent(sh.customerEmail)}`} className="link-u mt-2 inline-block text-sm">Customer record</Link>
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">Recipient</h2>
              {sh.recipient ? (
                <>
                  <p className="mt-2 font-semibold">{sh.recipient.name}</p>
                  {sh.recipient.email && <p className="text-sm"><a className="link-u" href={`mailto:${sh.recipient.email}`}>{sh.recipient.email}</a></p>}
                  {sh.recipient.phone && <p className="text-sm">{sh.recipient.phone}</p>}
                </>
              ) : <p className="t-small mt-2">Not recorded.</p>}
              <p className="t-small mt-2">{sh.deliveryAddress || "No delivery address"}</p>
              <p className="t-small">{placeLabel(sh.destination)}</p>
            </div>
          </section>

          <section className="card p-6" aria-labelledby="pkg-h">
            <h2 id="pkg-h" className="font-semibold">Package</h2>
            <dl className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-4">
              <div className="sm:col-span-4"><Item k="Description" v={sh.cargo.description} /></div>
              <Item k="Packages" v={String(sh.cargo.quantity)} />
              <Item k="Weight" v={`${sh.cargo.weightKg} kg`} />
              <Item k="Dimensions" v={sh.cargo.lengthCm && sh.cargo.widthCm && sh.cargo.heightCm ? `${sh.cargo.lengthCm} × ${sh.cargo.widthCm} × ${sh.cargo.heightCm} cm` : "Not given"} />
            </dl>
          </section>

          {canUpdate && (
            <section className="card p-6" aria-labelledby="post-h">
              <h2 id="post-h" className="mb-4 font-semibold">Post a tracking update</h2>
              <EventForm id={sh.id} current={sh.status} origin={placeLabel(sh.origin)} destination={placeLabel(sh.destination)} />
            </section>
          )}

          <section className="card p-6" aria-labelledby="tl-h">
            <div className="mb-5 flex items-baseline justify-between gap-3">
              <h2 id="tl-h" className="font-semibold">Tracking timeline</h2>
              <span className="t-small">{events.length} update{events.length === 1 ? "" : "s"} · customers see headline, details, place and time</span>
            </div>
            {events.length === 0 ? <p className="t-small">No updates yet.</p> : (
              <ol className="relative">
                {events.map((e, i) => (
                  <li key={e.id} className="relative grid grid-cols-[24px_1fr] gap-4 pb-7 last:pb-0">
                    {i < events.length - 1 && <span aria-hidden className="absolute bottom-0 left-[11px] top-6 w-px bg-line" />}
                    <span aria-hidden className="relative mt-1 grid size-6 place-items-center">
                      <span className={`size-2.5 rounded-full ${e.status === "exception" || e.status === "cancelled" ? "bg-danger" : e.status === "on_hold" ? "bg-warn" : e.status === "delivered" ? "bg-ok" : i === 0 ? "bg-accent" : "bg-[#c9c1b1]"}`} />
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2"><span className="font-semibold tracking-[-0.01em]">{e.title}</span><span className="chip chip-neutral">{SHIPMENT_STATUS_LABEL[e.status]}</span></p>
                      {e.description && <p className="t-body mt-0.5 text-[0.95rem]">{e.description}</p>}
                      <p className="t-small mt-1">
                        <time dateTime={e.at}>{fmtDateTime(e.at)}</time>
                        {e.location ? ` · ${e.location}` : ""}
                        {e.location && e.lat == null ? " (not placed on the map)" : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">Posted by {e.createdBy ?? "system"}{e.editedAt ? ` · corrected by ${e.editedBy} on ${fmtDateTime(e.editedAt)}` : ""}</p>
                      {canUpdate && <EditEventForm id={sh.id} ev={{ id: e.id, status: e.status, title: e.title, description: e.description, location: e.location, at: e.at }} />}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-6">
          {pts.length > 0 ? (
            <div>
              <StaticRouteMap points={pts} mode={sh.mode} className="h-[320px]" />
              <p className="t-small mt-2">{sh.mode === "road" ? "Road legs are routed with OSRM where a route exists." : "Dashed line: straight great-circle connection, not a calculated route."}</p>
            </div>
          ) : <p className="card t-small p-6">Neither end of this shipment resolved to coordinates, so it can&rsquo;t be mapped.</p>}

          {canUpdate && (
            <section className="card p-6" aria-labelledby="det-h">
              <h2 id="det-h" className="mb-4 font-semibold">Contacts and delivery</h2>
              <DetailsForm
                id={sh.id}
                v={{
                  estimatedDelivery: sh.estimatedDelivery?.slice(0, 10) ?? "", deliveryAddress: sh.deliveryAddress ?? "", pickupAddress: sh.pickupAddress ?? "", customerEmail: sh.customerEmail,
                  customerPhone: sh.customerPhone ?? "", recipientName: sh.recipient?.name ?? "", recipientPhone: sh.recipient?.phone ?? "", recipientEmail: sh.recipient?.email ?? "",
                }}
                handling={sh.handling ?? []}
                transport={sh.transport ?? {}}
              />
            </section>
          )}

          <section className="card p-6" aria-labelledby="notes-h">
            <h2 id="notes-h" className="font-semibold">Operational notes <span className="t-small font-normal">(internal)</span></h2>
            <ul className="mb-4 mt-3 space-y-3 text-sm">
              {notes.docs.map((n) => <li key={n.id} className="rounded-xl bg-surface-2/60 p-3"><p className="whitespace-pre-line">{n.get("body")}</p><p className="mt-1 text-xs text-muted">{n.get("by")} · {fmtDateTime(n.get("at"))}</p></li>)}
              {notes.empty && <li className="t-small">No notes yet.</li>}
            </ul>
            {canUpdate && <NoteForm action={addNoteAction} id={sh.id} kind="shipments" />}
          </section>

          <section className="card p-6" aria-labelledby="docs-h">
            <h2 id="docs-h" className="mb-3 font-semibold">Documents</h2>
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

          {history && (
            <section className="card p-6" aria-labelledby="hist-h">
              <h2 id="hist-h" className="font-semibold">Administrative history</h2>
              <ul className="mt-3 space-y-3 text-sm">
                {auditRows.map((a) => (
                  <li key={a.id}>
                    <span className="font-medium">{describeAudit(a.action, a.details)}</span>
                    <span className="block text-xs text-muted">{a.actorEmail ?? "system"} · {fmtDateTime(a.at)}</span>
                  </li>
                ))}
                {auditRows.length === 0 && <li className="t-small">Nothing recorded.</li>}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Item({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div>
      <dt className="text-muted">{k}</dt>
      <dd className="mt-0.5 break-words font-medium">{v}</dd>
      {sub && <dd className="text-xs text-muted">{sub}</dd>}
    </div>
  );
}
