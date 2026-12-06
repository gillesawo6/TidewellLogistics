import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/site/PageHeader";
import { QuoteView } from "@/components/quotes/QuoteView";
import { getSession } from "@/lib/server/auth";
import { getQuoteForViewer } from "@/lib/server/quotes";
import { getShipment } from "@/lib/server/shipments";

export const metadata: Metadata = { title: "Your quotation", robots: { index: false, follow: false } };

/** Opened by private link (?t=token). Signed-in staff with quotes.view can open it too. */
export default async function GuestQuote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ id }, { t }] = await Promise.all([params, searchParams]);
  const session = await getSession();
  const q = await getQuoteForViewer(id, { session, token: t }).catch(() => null);
  if (!q) notFound();
  const sh = q.shipmentId ? await getShipment(q.shipmentId) : null;
  return (
    <>
      <PageHeader eyebrow="Quotation" title={`Quote ${q.reference}`} lead={`Prepared for ${q.contact.name}${q.contact.company ? `, ${q.contact.company}` : ""}.`} />
      <section className="wrap pb-28">
        <QuoteView q={q} token={t} shipment={sh ? { id: sh.id, trackingNumber: sh.trackingNumber } : null} />
      </section>
    </>
  );
}
