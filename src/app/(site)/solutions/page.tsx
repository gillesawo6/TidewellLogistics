import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/site/PageHeader";
import { Words } from "@/components/motion/Words";
import { Photo } from "@/components/ui/Photo";

export const metadata: Metadata = {
  title: "Shipping solutions",
  description: "Shipping set up around how you trade: importers, exporters, distributors and families sending goods home.",
  alternates: { canonical: "/solutions" },
};

const SOLUTIONS = [
  {
    title: "Importers",
    body: "Consolidated buying from Europe, China and the Gulf, cleared in Douala and delivered to your warehouse. We check invoices and HS codes before the goods sail, so the duty bill holds no surprises.",
    points: ["Supplier pickup at origin", "Pre-arrival document checks", "Clearance and delivery inland"],
    image: "/photos/sea-vessel-aerial.jpg",
    alt: "A container ship alongside a quay with cranes loading containers",
    href: "/quote?mode=sea",
  },
  {
    title: "Exporters",
    body: "Coffee, cocoa, timber and manufactured goods out through the port or the airport, with the export declarations, phytosanitary and origin certificates prepared alongside the booking.",
    points: ["Container stuffing supervised", "Export documentation", "Carrier booking and bill of lading"],
    image: "/photos/terminal-cranes.jpg",
    alt: "Ship-to-shore cranes working a red container vessel",
    href: "/quote?mode=sea",
  },
  {
    title: "Distributors",
    body: "Stock held close to the port, picked to order and trucked across Cameroon and the CEMAC region, with every release recorded against your instruction.",
    points: ["Warehousing and cross-dock", "Regional trucking", "Monthly stock and shipment reports"],
    image: "/photos/warehouse-racks.jpg",
    alt: "Pallet racking and stock in a large warehouse",
    href: "/services/warehousing",
  },
  {
    title: "Families and individuals",
    body: "Household goods, vehicles and parcels sent home or brought back, priced by the box or the container, with door delivery at the other end.",
    points: ["Shared container space", "Vehicle shipping", "Door delivery"],
    image: "/photos/road-freight.jpg",
    alt: "A truck carrying a container along a highway",
    href: "/quote",
  },
];

export default function SolutionsPage() {
  return (
    <>
      <PageHeader eyebrow="Shipping solutions" title="Set up around how you trade." lead="The services are the same parts. How we put them together depends on what you ship, how often and who receives it." />
      <section className="wrap space-y-28 pb-28 pt-4 lg:space-y-36">
        {SOLUTIONS.map((s, i) => (
          <article key={s.title} className="grid items-center gap-10 lg:grid-cols-12 lg:gap-x-6">
            <div className={`photo-frame aspect-[4/5] !rounded-[6px] lg:col-span-6 ${i % 2 ? "lg:order-2 lg:col-start-7" : ""}`} data-reveal="clip">
              <Photo src={s.image} alt={s.alt} sizes="(max-width: 1024px) 100vw, 50vw" />
            </div>
            <div className={i % 2 ? "lg:col-span-5" : "lg:col-span-5 lg:col-start-8"}>
              <p className="t-tag text-muted"><span className="text-accent">{String(i + 1).padStart(2, "0")}</span> — Solution</p>
              <h2 data-reveal className="t-h1 mt-4"><Words text={s.title} /></h2>
              <p className="t-lead mt-5">{s.body}</p>
              <ul className="mt-8 divide-y divide-line border-y border-line">
                {s.points.map((p) => (
                  <li key={p} className="py-3.5 font-medium">{p}</li>
                ))}
              </ul>
              {/* Tertiary: the page's one primary action is the closing band; each row offers a quiet way in. */}
              <Link href={s.href} className="group link-u mt-8 inline-flex min-h-11 items-center gap-2 font-semibold text-ink">
                Plan a shipment <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
