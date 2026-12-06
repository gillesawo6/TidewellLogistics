import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { ShipmentChip } from "@/components/ui/Status";
import { requireUser } from "@/lib/server/auth";
import { myShipments } from "@/lib/server/portal";
import { MODE_LABEL } from "@/lib/domain";
import { fmtDate } from "@/lib/site";

export const metadata = { title: "Shipments" };

export default async function MyShipments() {
  const s = await requireUser();
  const list = await myShipments(s.uid);
  return (
    <>
      <PageTitle title="Shipments" lead="Every booking on your account, current and past." />
      {list.length === 0 ? (
        <Empty title="No shipments yet" body="When you accept and book a quotation, the shipment and its tracking number appear here." action={<Link href="/portal/quotes" className="btn btn-secondary btn-sm">See quotations</Link>} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[720px]">
            <thead><tr><th>Tracking</th><th>Route</th><th>Method</th><th>Booked</th><th>Delivery</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td><Link href={`/portal/shipments/${x.id}`} className="t-mono link-u font-medium">{x.trackingNumber}</Link></td>
                  <td>{x.origin.city} → {x.destination.city}</td>
                  <td>{MODE_LABEL[x.mode]}</td>
                  <td>{fmtDate(x.createdAt)}</td>
                  <td>{x.deliveredAt ? fmtDate(x.deliveredAt) : x.estimatedDelivery ? `ETA ${fmtDate(x.estimatedDelivery)}` : "—"}</td>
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
