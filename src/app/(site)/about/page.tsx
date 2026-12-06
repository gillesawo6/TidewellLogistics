import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/site/PageHeader";
import { Words } from "@/components/motion/Words";
import { Photo } from "@/components/ui/Photo";
import { RouteSteps } from "@/components/site/RouteSteps";
import { getSettings } from "@/lib/server/content";
import { HOW_IT_WORKS } from "@/lib/copy";

export const metadata: Metadata = {
  title: "About us",
  description: "Who we are, what we promise and how a shipment moves with us from quotation to proof of delivery.",
  alternates: { canonical: "/about" },
};

export default async function AboutPage() {
  const s = await getSettings();
  return (
    <>
      <PageHeader eyebrow={`About ${s.companyName}`} title="A forwarder you can call by name." lead={s.intro} photo={{ src: "/photos/gantry-cranes.jpg", alt: "A row of container gantry cranes along a quay", position: "50% 40%" }} />

      <section className="wrap py-24">
        <div className="grid gap-12 md:grid-cols-2 md:gap-20">
          <div>
            <h2 className="t-tag text-muted">Mission</h2>
            <p className="mt-4 text-[clamp(1.35rem,2.2vw,1.9rem)] font-medium leading-snug tracking-[-0.025em]">{s.mission}</p>
          </div>
          <div>
            <h2 className="t-tag text-muted">Vision</h2>
            <p className="mt-4 text-[clamp(1.35rem,2.2vw,1.9rem)] font-medium leading-snug tracking-[-0.025em] text-ink-2">{s.vision}</p>
          </div>
        </div>
      </section>

      <section className="bg-surface py-24" aria-labelledby="values-h">
        <div className="wrap">
          <h2 id="values-h" data-reveal className="t-h1 max-w-[16ch]"><Words text="Four things we won’t trade away." /></h2>
          <ol className="mt-12 grid gap-x-6 border-t border-ink/80 md:grid-cols-2">
            {s.values.map((v, i) => (
              <li key={v.title} data-reveal="fade" className="border-b border-line py-8 md:pr-10">
                <span className="t-tag text-accent">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="t-h3 mt-3">{v.title}</h3>
                <p className="t-body mt-2 max-w-md">{v.body}</p>
              </li>
            ))}
          </ol>
          {s.stats.length > 0 && (
            <dl className="mt-14 grid grid-cols-2 gap-8 md:grid-cols-4">
              {s.stats.map((st) => (
                <div key={st.label}>
                  <dt className="t-small">{st.label}</dt>
                  <dd className="t-num mt-2 text-4xl font-semibold tracking-[-0.04em]">{st.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      <section id="how-it-works" className="py-24 sm:py-32" aria-labelledby="how-h">
        <div className="wrap grid gap-14 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <p className="t-tag text-muted">How it works</p>
            <h2 id="how-h" className="t-h1 mt-4 max-w-[13ch]">Six stops, one coordinator.</h2>
            <p className="t-lead mt-6 max-w-md">The same person who prices your quotation follows the shipment through to the signature.</p>
            <Link href="/quote" className="btn btn-primary mt-8">
              Start with a quote <ArrowRight aria-hidden className="arrow size-4" />
            </Link>
          </div>
          <RouteSteps steps={HOW_IT_WORKS} />
        </div>
      </section>

      <section data-nav-dark className="bg-night py-24 text-white" aria-labelledby="where-h">
        <div className="wrap grid items-center gap-12 lg:grid-cols-2">
          <div>
            <h2 id="where-h" className="t-h2 !text-white">Where to find us</h2>
            <ul className="mt-8 space-y-6">
              {s.offices.map((o) => (
                <li key={o.name}>
                  <p className="text-sm text-white/55">{o.name}</p>
                  <p className="mt-1 text-xl font-medium tracking-[-0.02em]">{o.street}, {o.city}, {o.country}</p>
                </li>
              ))}
            </ul>
            <Link href="/contact" className="btn btn-glass mt-10">Contact and opening hours</Link>
          </div>
          <div className="photo-frame aspect-[4/3] !rounded-[6px]" data-reveal="clip">
            <Photo src="/photos/rail-terminal.jpg" alt="A gantry crane over stacked containers at the Freightliner rail terminal in Birmingham" sizes="(max-width: 1024px) 100vw, 50vw" />
          </div>
        </div>
      </section>
    </>
  );
}
