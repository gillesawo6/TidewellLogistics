import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { Filters } from "@/components/admin/Filters";
import { ShipmentChip } from "@/components/ui/Status";
import { requireStaffPage, hasPerm } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { MODE_LABEL, SHIPMENT_STATUSES, SHIPMENT_STATUS_LABEL, type Shipment } from "@/lib/domain";
import { fmtDate } from "@/lib/site";

export const metadata = { title: "Shipments" };

export default async function AdminShipments({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const s = await requireStaffPage("shipments.view");
  const { q, status } = await searchParams;
  const col = adminDb().collection("shipments");
  const snap = status && (SHIPMENT_STATUSES as readonly string[]).includes(status) ? await col.where("status", "==", status).limit(500).get() : await col.orderBy("createdAt", "desc").limit(500).get();
  let list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Shipment).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (status === "active") list = list.filter((x) => x.status !== "delivered");
  if (q) {
    const n = q.toLowerCase().replace(/\s/g, "");
    list = list.filter((x) => [x.reference, x.trackingNumber, x.customerName, x.customerEmail, x.origin.city, x.destination.city].some((v) => v?.toLowerCase().replace(/\s/g, "").includes(n)));
  }
  return (
    <>
      <PageTitle title="Shipments" lead={`${list.length} shown`} actions={hasPerm(s, "shipments.create") ? <Link href="/admin/shipments/new" className="btn btn-primary">New shipment</Link> : null} />
      <Filters q={q} status={status} placeholder="Tracking number, reference, customer, city…" options={[["active", "All active"], ...SHIPMENT_STATUSES.map((x) => [x, SHIPMENT_STATUS_LABEL[x]] as [string, string])]} />
      {list.length === 0 ? <Empty title="No shipments match." /> : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[900px]">
            <thead><tr><th>Tracking</th><th>Customer</th><th>Route</th><th>Method</th><th>Booked</th><th>ETA</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td><Link href={`/admin/shipments/${x.id}`} className="t-mono link-u font-medium">{x.trackingNumber}</Link><span className="t-small t-mono block">{x.reference}</span></td>
                  <td><span className="block font-medium">{x.customerName}</span><span className="t-small">{x.customerEmail}</span></td>
                  <td>{x.origin.city} → {x.destination.city}</td>
                  <td>{MODE_LABEL[x.mode]}</td>
                  <td>{fmtDate(x.createdAt)}</td>
                  <td>{x.deliveredAt ? `Delivered ${fmtDate(x.deliveredAt)}` : fmtDate(x.estimatedDelivery)}</td>
                  <td><ShipmentChip status={x.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
