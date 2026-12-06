import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/site/PageHeader";
import { Photo } from "@/components/ui/Photo";
import { getServices } from "@/lib/server/content";

export const metadata: Metadata = {
  title: "Services",
  description: "Air, sea, road and express freight, customs clearance, warehousing and forwarding, from and to Central Africa.",
  alternates: { canonical: "/services" },
};

type S = Awaited<ReturnType<typeof getServices>>[number];

/** One service in the index: a tall photograph, the mono number and mode, the name set large. */
function Entry({ s, n }: { s: S; n: number }) {
  return (
    <li>
      <Link href={`/services/${s.slug}`} className="group block">
        <div className="photo-frame aspect-[4/5] !rounded-[6px]" data-reveal="clip">
          <Photo src={s.image} alt={s.imageAlt} frame={4 / 5} sizes="(max-width: 768px) 100vw, 46vw" />
        </div>
        <p className="t-tag mt-6 flex items-center gap-3 text-muted">
          <span className="text-accent">{String(n).padStart(2, "0")}</span>
          <span aria-hidden className="h-px w-6 bg-line" />
          {s.mode ?? "Service"}
        </p>
        <h2 className="mt-3 flex items-start justify-between gap-4 text-[clamp(1.8rem,3vw,2.6rem)] font-semibold leading-[1.02] tracking-[-0.04em]">
          {s.title}
          <ArrowUpRight aria-hidden className="mt-1.5 size-6 shrink-0 text-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
        </h2>
        <p className="t-body mt-3 max-w-[42ch]">{s.summary}</p>
      </Link>
    </li>
  );
}

export default async function ServicesPage() {
  const services = await getServices();
  return (
    <>
      <PageHeader eyebrow={`Services — ${String(services.length).padStart(2, "0")}`} title="Everything between your door and theirs." lead="Pick one service or let us combine them. Every shipment gets one coordinator, one quotation and one tracking number." />
      <section className="wrap pb-28 pt-4">
        {/* One list in reading order; on wider screens every second entry drops lower, so the index reads as a stagger. */}
        <ul className="grid gap-x-6 gap-y-20 md:grid-cols-2 md:pb-40 lg:gap-x-[8.33%] md:[&>li:nth-child(even)]:translate-y-40">
          {services.map((s, i) => (
            <Entry key={s.slug} s={s} n={i + 1} />
          ))}
        </ul>
      </section>
    </>
  );
}
