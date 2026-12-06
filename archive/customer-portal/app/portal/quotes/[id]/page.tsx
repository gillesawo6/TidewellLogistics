import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/AppShell";
import { QuoteView } from "@/components/quotes/QuoteView";
import { requireUser } from "@/lib/server/auth";
import { getQuoteForViewer } from "@/lib/server/quotes";
import { getShipment } from "@/lib/server/shipments";

export default async function MyQuote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/portal/quotes/${id}`);
  const q = await getQuoteForViewer(id, { session: s });
  if (!q || (q.customerUid !== s.uid && s.profile.role === "customer")) notFound();
  const sh = q.shipmentId ? await getShipment(q.shipmentId) : null;
  return (
    <>
      <Link href="/portal/quotes" className="link-u text-sm text-muted">← All quotations</Link>
      <div className="mt-3"><PageTitle title={`Quote ${q.reference}`} /></div>
      <QuoteView q={q} portal shipment={sh ? { id: sh.id, trackingNumber: sh.trackingNumber } : null} />
    </>
  );
}
