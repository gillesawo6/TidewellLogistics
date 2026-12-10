import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import { TrackBox } from "@/components/site/TrackBox";
import { HeroFilm } from "@/components/site/HeroFilm";
import { ShipmentStory, type Scene } from "@/components/site/ShipmentStory";
import { ServiceRail } from "@/components/site/ServiceRail";
import { Words } from "@/components/motion/Words";
import { getServices, getSettings, getTestimonials } from "@/lib/server/content";
import { siteUrl } from "@/lib/site";

/** Home sections are whole screens on desktop (see .sec in globals.css). */
const screens = (h: 1 | 2) => ({ "--h": h }) as React.CSSProperties;

/** Short operational tags for the rail, in the mono voice. */
const TAG: Record<string, string> = {
  air: "Air",
  sea: "Sea",
  road: "Road",
  express: "Express",
  "customs-clearance": "Customs",
  warehousing: "Storage",
  "freight-forwarding": "Forwarding",
  "business-logistics": "Contract logistics",
};

/** One shipment, five scenes. The copy follows the real process: quote, booking, milestones, customs, proof of delivery. */
const SCENES: Scene[] = [
  {
    label: "Collection",
    title: "Collected, weighed, checked.",
    body: "We collect from your door or you drop at our warehouse. The cargo is weighed, measured and checked against the booking before any paperwork is filed.",
    image: "/photos/felixstowe-port.jpg",
    alt: "Container cranes over a ship stacked high with containers at the Port of Felixstowe",
    position: "50% 60%",
  },
  {
    label: "Movement",
    title: "Booked, cleared, loaded.",
    body: "Space is booked on the flight, vessel or truck that fits your dates. Export customs is cleared, and the cargo is loaded with its documents.",
    image: "/photos/air-pallet-loading.jpg",
    alt: "Palletised cargo on a loader beside the hold of a wide-body aircraft",
    position: "40% 55%",
  },
  {
    label: "Transit",
    title: "Every stop, posted as it happens.",
    body: "Each milestone goes to your tracking page and your inbox. If a date slips, you hear it from us first, with the reason and the new date.",
    image: "/photos/ship-underway.jpg",
    alt: "A large container ship under way, fully loaded",
    position: "50% 50%",
  },
  {
    label: "Arrival",
    title: "Cleared at the other end.",
    body: "Import customs, duties and release are handled at arrival, so the cargo doesn't sit at the port waiting for a signature.",
    image: "/photos/southampton-aerial.jpg",
    alt: "Aerial view of the container stacks and cranes at the Port of Southampton",
    position: "50% 50%",
  },
  {
    label: "Delivery",
    title: "Signed for at the door.",
    body: "Delivered against a signature, with proof of delivery in your portal. Then the shipment closes, and the next one starts from your saved details.",
    image: "/photos/container-lorry.jpg",
    alt: "An articulated lorry carrying a shipping container on an English road",
    position: "55% 55%",
  },
];

export default async function Home() {
  const [s, services, testimonials] = await Promise.all([getSettings(), getServices(), getTestimonials()]);
  const hq = s.offices[0];
  const rail = services.map((x) => ({
    slug: x.slug,
    title: x.title,
    summary: x.summary,
    image: x.image,
    imageAlt: x.imageAlt,
    tag: TAG[x.mode ?? x.slug] ?? "Service",
  }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: s.companyName,
    url: siteUrl(),
    logo: `${siteUrl()}/icon.svg`,
    description: s.tagline,
    address: s.offices.map((o) => ({ "@type": "PostalAddress", streetAddress: o.street, addressLocality: o.city, addressCountry: o.country })),
    email: s.emails[0]?.address,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── Hero: a night shift at a container terminal, the claim, and the two ways in ── */}
      <section
        data-enter
        data-nav-dark
        className="relative isolate flex min-h-[calc(100svh-var(--nav-h))] flex-col justify-end overflow-hidden bg-night text-white lg:min-h-[100svh]"
      >
        <HeroFilm
          poster="/photos/terminal-night.jpg"
          alt="A container terminal at night, cranes working a berthed ship under floodlights"
          webm="/video/terminal-night.webm"
          mp4="/video/terminal-night.mp4"
        />
        <div className="hero-scrim" aria-hidden />
        <div data-hero-copy className="wrap relative z-[1] pb-8 pt-28 will-change-transform lg:pb-10">
          <div className="hero-text">
            <p className="enter enter-1 t-tag flex items-center gap-3 text-white/85">
              <span className="size-1.5 rounded-full bg-[#f0b392]" aria-hidden />
              {hq ? `${hq.city}, ${hq.country}` : "United Kingdom"} — Air · Sea · Road
            </p>
            <h1 className="t-mega mt-6 !text-white">
              <span className="line"><span style={{ "--i": 0 } as React.CSSProperties}>Freight between</span></span>
              <span className="line"><span style={{ "--i": 1 } as React.CSSProperties}>the UK</span></span>
              <span className="line"><span style={{ "--i": 2 } as React.CSSProperties}>and the world.</span></span>
            </h1>
          </div>
          {/* The strip: one rule across the page, the promise and the quote on the left, tracking on the right. */}
          <div className="enter enter-4 mt-10 grid items-end gap-8 border-t border-white/20 pt-7 lg:mt-14 lg:grid-cols-12 lg:gap-x-6">
            <div className="lg:col-span-5">
              <p className="max-w-[44ch] text-[clamp(1rem,1.2vw,1.1rem)] leading-relaxed text-white/85">
                {hq ? `From ${hq.city}, one` : "One"} team books the space, clears customs and stays with your cargo until it is signed for.
              </p>
              <Link href="/quote" className="btn btn-accent btn-lg mt-6">
                Request a quote <ArrowRight aria-hidden className="arrow size-4" />
              </Link>
            </div>
            <div className="lg:col-span-6 lg:col-start-7" data-hero-track>
              <TrackBox label="Track a shipment" />
            </div>
          </div>
        </div>
      </section>

      {/* ── Services: an editorial rail, every service with its own photograph ── */}
      <section className="sec" style={screens(1)} aria-labelledby="services-h">
        <div className="wrap">
          <div className="grid items-end gap-8 lg:grid-cols-12 lg:gap-x-6">
            <div className="lg:col-span-7">
              <p className="t-tag text-muted">Services — {String(rail.length).padStart(2, "0")}</p>
              <h2 id="services-h" data-reveal className="t-h1 mt-4 max-w-[16ch]">
                <Words text="Every freight service, run by one team." />
              </h2>
            </div>
            <div className="lg:col-span-5 lg:justify-self-end" data-reveal="fade">
              <p className="t-body max-w-[40ch]">Air, sea and road, and the customs, storage and paperwork around them. One coordinator follows each booking from quote to proof of delivery.</p>
              <Link href="/services" className="link-u mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-ink">
                See all services <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
          </div>
        </div>
        <div className="mt-12">
          <ServiceRail items={rail} labelledBy="services-h" />
        </div>
      </section>

      {/* ── How it works: one shipment's journey, pinned and scrubbed by the scroll ── */}
      <ShipmentStory scenes={SCENES} eyebrow="How shipping works" heading="How freight moves, from quote to signature." />

      {/* ── Promises: the photograph holds one half of the screen, the promises the other ── */}
      <section className="relative grid bg-ground lg:min-h-screen lg:grid-cols-2" aria-labelledby="values-h">
        <div className="relative aspect-[4/3] overflow-hidden lg:aspect-auto" data-reveal="clip">
          <Photo src="/photos/hero-terminal.jpg" alt="A loaded container ship berthed under ship-to-shore cranes" fill sizes="(max-width: 1024px) 100vw, 50vw" position="62% 50%" />
        </div>
        <div className="flex flex-col justify-center px-[var(--gutter)] py-16 lg:pl-16 lg:pr-[max(var(--gutter),calc((100vw-1200px)/2))] lg:py-[72px]">
          <p className="t-tag text-muted">What we hold ourselves to</p>
          <h2 id="values-h" data-reveal className="t-h1 mt-4 max-w-[14ch]">
            <Words text="Four promises behind every freight booking." />
          </h2>
          <ol className="mt-10 border-t border-ink/80">
            {s.values.map((v, i) => (
              <li key={v.title} data-reveal="fade" className="grid grid-cols-[3.25rem_1fr] gap-x-4 border-b border-line py-6" style={{ transitionDelay: `${i * 70}ms` }}>
                <span className="t-tag pt-1.5 text-accent">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-[clamp(1.3rem,1.7vw,1.6rem)] font-semibold leading-tight tracking-[-0.03em]">{v.title}</h3>
                  <p className="t-body mt-1.5 max-w-[46ch]">{v.body}</p>
                </div>
              </li>
            ))}
          </ol>
          {s.stats.length > 0 && (
            <dl className="mt-10 grid grid-cols-2 gap-6 md:grid-cols-4">
              {s.stats.map((st) => (
                <div key={st.label}>
                  <dt className="t-tag text-muted">{st.label}</dt>
                  <dd className="t-num mt-2 text-3xl font-semibold tracking-[-0.04em]">{st.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className="sec" style={screens(1)} aria-labelledby="voices-h">
          <div className="wrap">
            <h2 id="voices-h" data-reveal className="t-h1">
              <Words text="Customers on shipping with us." />
            </h2>
            <ul className="mt-12 grid gap-x-6 md:grid-cols-2 lg:grid-cols-3">
              {testimonials.map((t) => (
                <li key={t.id} className="border-t border-ink/80 py-8">
                  <blockquote className="text-xl leading-snug tracking-[-0.015em]">“{t.quote}”</blockquote>
                  <p className="t-tag mt-6 text-muted">
                    <span className="text-ink">{t.name}</span>
                    {t.company ? ` — ${t.company}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
