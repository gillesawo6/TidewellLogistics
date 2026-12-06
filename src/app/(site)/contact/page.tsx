import type { Metadata } from "next";
import { PageHeader } from "@/components/site/PageHeader";
import { ContactForm } from "@/components/forms/ContactForm";
import { StaticRouteMap } from "@/components/map/MapClient";
import { getSettings } from "@/lib/server/content";
import { getSession } from "@/lib/server/auth";
import { waLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Email, call or message us on WhatsApp, or visit the office. We reply to messages within one working day.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const [s, session] = await Promise.all([getSettings(), getSession()]);
  const offices = s.offices.filter((o) => o.lat != null && o.lng != null);
  return (
    <>
      <PageHeader eyebrow="Contact" title="Talk to a coordinator." lead="Questions about a quote, a shipment on the way or the paperwork for one. Write, call or come by." />
      <section className="wrap grid gap-12 pb-24 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        <ContactForm defaults={{ name: session?.profile.name, email: session?.email }} />
        {/* One ruled directory: every way to reach us, labelled in the mono voice. */}
        <dl className="self-start border-t border-ink/80">
          {s.emails.map((e) => (
            <Row key={e.address} label={e.label}>
              <a className="link-u text-lg font-semibold tracking-[-0.02em]" href={`mailto:${e.address}`}>{e.address}</a>
            </Row>
          ))}
          {s.phones.map((p) => (
            <Row key={p.number} label={p.label}>
              <a className="link-u text-lg font-semibold tracking-[-0.02em]" href={`tel:${p.number.replace(/\s/g, "")}`}>{p.number}</a>
            </Row>
          ))}
          {s.whatsapp.enabled && s.whatsapp.number && (
            <Row label="WhatsApp">
              <a className="link-u text-lg font-semibold tracking-[-0.02em]" href={waLink(s.whatsapp.number, s.whatsapp.message)} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a>
            </Row>
          )}
          {s.hours.length > 0 && (
            <Row label="Opening hours">
              {s.hours.map((h) => (
                <span key={h.days} className="flex justify-between gap-4">
                  <span>{h.days}</span>
                  <span className="t-num font-medium">{h.time}</span>
                </span>
              ))}
            </Row>
          )}
          {s.offices.map((o) => (
            <Row key={o.name} label={o.name}>
              <span className="block">{o.street}, {o.city}, {o.country}</span>
              {o.lat != null && o.lng != null && (
                <a className="link-u mt-1 inline-block text-sm font-medium" href={`https://www.openstreetmap.org/?mlat=${o.lat}&mlon=${o.lng}#map=15/${o.lat}/${o.lng}`} target="_blank" rel="noopener noreferrer">
                  See the area
                </a>
              )}
            </Row>
          ))}
        </dl>
      </section>
      {offices.length > 0 && (
        <section className="wrap pb-28">
          <StaticRouteMap points={offices.map((o) => ({ lat: o.lat!, lng: o.lng!, label: `${o.name} · ${o.city}`, kind: "office" as const }))} className="h-[420px]" />
        </section>
      )}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5 border-b border-line py-5 sm:grid-cols-[9rem_1fr] sm:gap-4">
      <dt className="t-tag pt-1 text-[0.7rem] text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
