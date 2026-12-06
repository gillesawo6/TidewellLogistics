import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import { HideOn } from "./HideOn";
import { Words } from "@/components/motion/Words";
import type { Service, SiteSettings } from "@/lib/domain";
import { BackToTop } from "./BackToTop";

export function Footer({ settings: s, services }: { settings: SiteSettings; services: Service[] }) {
  const year = new Date().getFullYear();
  const mark = s.companyName.split(" ")[0];
  const cols: { title: string; links: { href: string; label: string }[] }[] = [
    { title: "Services", links: services.map((x) => ({ href: `/services/${x.slug}`, label: x.title })) },
    {
      title: "Ship with us",
      links: [
        { href: "/quote", label: "Request a quote" },
        { href: "/track", label: "Track a shipment" },
        { href: "/solutions", label: "Shipping solutions" },
        { href: "/about#how-it-works", label: "How shipping works" },
      ],
    },
    {
      title: "Company",
      links: [
        { href: "/about", label: "About us" },
        { href: "/contact", label: "Contact" },
        { href: "/login", label: "Staff sign-in" },
      ],
    },
  ];
  const linkCls = "inline-flex min-h-11 items-center text-[0.93rem] text-ink-2 transition-colors hover:text-ink";

  return (
    <footer className="footer closing bg-surface" aria-label="Site footer">
      <div className="wrap pb-4">
        {/* The close: the main action over the port at dusk, full bleed (not on the quote page itself). */}
        <HideOn paths={["/quote", "/login", "/forgot-password", "/access-denied"]}>
          <div data-nav-dark className="closing__cta relative isolate mx-[calc(50%_-_50vw)] mb-16 flex min-h-[78svh] items-end overflow-hidden bg-night text-white lg:mb-20">
            <div className="absolute inset-0 -z-10" data-reveal="clip">
              <Photo src="/photos/port-dusk.jpg" alt="" decorative fill sizes="100vw" position="50% 60%" />
            </div>
            <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgb(11_18_32/0.88)_0%,rgb(11_18_32/0.45)_45%,rgb(11_18_32/0.1)_100%)]" />
            <div className="wrap grid gap-8 pb-14 pt-32 lg:grid-cols-12 lg:items-end lg:gap-x-6 lg:pb-20">
              <div className="lg:col-span-8">
                <p className="t-tag text-white/75">Next shipment</p>
                <h2 id="close-h" data-reveal className="t-mega mt-5 max-w-[13ch] !text-white">
                  <Words text="Request a quote for your next shipment." />
                </h2>
              </div>
              <div className="lg:col-span-4" data-reveal="fade">
                <p className="max-w-[38ch] leading-relaxed text-white/85">Send the route, the weight and the dates. We reply with a quotation you can accept online.</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link href="/quote" className="btn btn-accent btn-lg">
                    Request a quote <ArrowRight aria-hidden className="arrow size-4" />
                  </Link>
                  <Link href="/contact" className="btn btn-glass btn-lg">
                    Talk to the team
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </HideOn>
        <div className="closing__links pt-4 first:pt-16 lg:first:pt-24">
          <div className="grid gap-x-6 gap-y-12 lg:grid-cols-12">
            {/* The contact block leads: the footer's real job is reaching a person. */}
            <div className="lg:col-span-5">
              <p className="t-tag text-muted">Talk to a coordinator</p>
              <ul className="mt-5 grid gap-5">
                {s.emails.slice(0, 2).map((e) => (
                  <li key={e.address}>
                    <span className="t-tag block text-[0.7rem] text-muted">{e.label}</span>
                    <a className="link-u mt-1 inline-flex min-h-11 items-center break-all text-[clamp(1.25rem,2vw,1.75rem)] font-semibold tracking-[-0.03em] text-ink" href={`mailto:${e.address}`}>
                      {e.address}
                    </a>
                  </li>
                ))}
              </ul>
              {s.phones.length > 0 && (
                <ul className="mt-5 flex flex-wrap gap-x-8 gap-y-1 text-[0.95rem]">
                  {s.phones.slice(0, 2).map((p) => (
                    <li key={p.number}>
                      <span className="text-muted">{p.label} </span>
                      <a className="link-u inline-flex min-h-11 items-center text-ink" href={`tel:${p.number.replace(/\s/g, "")}`}>
                        {p.number}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {/* Offices and hours, under the people to write to. */}
              <dl className="mt-10 grid gap-x-6 gap-y-6 border-t border-line pt-6 text-[0.93rem] sm:grid-cols-2">
                {s.offices.map((o) => (
                  <div key={o.name}>
                    <dt className="t-tag text-[0.7rem] text-muted">{o.name}</dt>
                    <dd className="mt-2 text-ink">
                      {o.street}
                      <br />
                      {o.city}, {o.country}
                    </dd>
                  </div>
                ))}
                {s.hours.length > 0 && (
                  <div>
                    <dt className="t-tag text-[0.7rem] text-muted">Opening hours</dt>
                    <dd className="mt-2 text-ink">
                      {s.hours.map((h) => (
                        <span key={h.days} className="block">
                          {h.days} <span className="t-num whitespace-nowrap text-muted">{h.time}</span>
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:col-span-7">
              {cols.map((c) => (
                <nav key={c.title} aria-label={c.title}>
                  <h3 className="t-tag text-muted">{c.title}</h3>
                  <ul className="mt-4">
                    {c.links.map((l) => (
                      <li key={l.href}>
                        <Link href={l.href} className={linkCls}>
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>

          {/* The name, set across the full width and cropped by the page edge. SVG sizes it to the wrap exactly. */}
          <div aria-hidden className="footer-mark mt-16 select-none overflow-hidden text-ink lg:mt-20">
            <svg viewBox="0 0 1000 192" className="block w-full" preserveAspectRatio="xMinYMin meet">
              <text x="0" y="210" textLength="1000" lengthAdjust="spacing" fill="currentColor" fontSize="279" fontWeight="600" letterSpacing="-14">
                {mark}
              </text>
            </svg>
          </div>

          <div className="flex flex-col gap-x-6 gap-y-1 border-t border-line pt-3 text-sm text-muted md:flex-row md:flex-wrap md:items-center">
            <p className="flex min-h-11 items-center">
              © {year} {s.companyName}
            </p>
            <Link className="inline-flex min-h-11 items-center hover:text-ink" href="/legal/privacy">
              Privacy policy
            </Link>
            <Link className="inline-flex min-h-11 items-center hover:text-ink" href="/legal/terms">
              Terms and conditions
            </Link>
            {s.social.map((x) => (
              <a key={x.url} className="inline-flex min-h-11 items-center hover:text-ink" href={x.url} rel="noopener noreferrer" target="_blank">
                {x.label}
              </a>
            ))}
            <Link className="inline-flex min-h-11 items-center hover:text-ink" href="/credits">
              Photographs and film via Wikimedia Commons
            </Link>
            <span className="md:ml-auto">
              <BackToTop />
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
