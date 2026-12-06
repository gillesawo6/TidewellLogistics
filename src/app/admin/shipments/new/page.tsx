import Link from "next/link";
import { PageTitle } from "@/components/app/AppShell";
import { NewShipmentForm } from "@/components/admin/NewShipmentForm";
import { requireStaffPage } from "@/lib/server/auth";

export const metadata = { title: "New shipment" };

export default async function NewShipment() {
  await requireStaffPage("shipments.create");
  return (
    <>
      <Link href="/admin/shipments" className="link-u text-sm text-muted">← Shipments</Link>
      <div className="mt-3"><PageTitle title="New shipment" lead="For bookings that didn't start as an online quote. A reference and tracking number are issued and the customer is emailed." /></div>
      <NewShipmentForm />
    </>
  );
}
