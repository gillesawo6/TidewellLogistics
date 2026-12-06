import type { Metadata } from "next";
import { PageHeader } from "@/components/site/PageHeader";
import { QuoteForm } from "@/components/forms/QuoteForm";
import { getSession } from "@/lib/server/auth";
import { MODES, type Mode } from "@/lib/domain";

export const metadata: Metadata = {
  title: "Request a quote",
  description: "Send your route, cargo and dates. A coordinator prices it from our rate cards and emails a quotation you can accept online.",
  alternates: { canonical: "/quote" },
};

export default async function QuotePage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const [{ mode }, session] = await Promise.all([searchParams, getSession()]);
  const initialMode = MODES.includes(mode as Mode) ? (mode as Mode) : undefined;
  return (
    <>
      <PageHeader
        eyebrow="Request a quote"
        title="Price a shipment."
        lead="Four short steps: the route, the cargo, who to contact, then a check. A coordinator prices it from our current rate cards and emails you a quotation to accept or decline."
      />
      <section className="wrap pb-28">
        <QuoteForm initialMode={initialMode} />
      </section>
    </>
  );
}
