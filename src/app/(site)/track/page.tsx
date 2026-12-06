import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, SearchX } from "lucide-react";
import { PageHeader } from "@/components/site/PageHeader";
import { TrackBox } from "@/components/site/TrackBox";
import { ProgressRail, Timeline } from "@/components/ui/Timeline";
import { ShipmentChip } from "@/components/ui/Status";
import { StaticRouteMap } from "@/components/map/MapClient";
import { trackPublic, type PublicTracking } from "@/lib/server/shipments";
import { isValidTrackingFormat } from "@/lib/server/ids";
import { hit } from "@/lib/server/rate-limit";
import { clientIp } from "@/lib/server/auth";
import { isFirebaseConfigured } from "@/lib/firebase/admin";
import { MODE_LABEL } from "@/lib/domain";
import { fmtDate, fmtDateTime } from "@/lib/site";
import type { MapPoint } from "@/components/map/RouteMap";

export const metadata: Metadata = {
  title: "Track a shipment",
  description: "Enter your tracking number to see where your shipment is, every milestone so far and the estimated delivery date.",
  alternates: { canonical: "/track" },
};

type Lookup = { kind: "none" } | { kind: "invalid" } | { kind: "notfound" } | { kind: "limited" } | { kind: "down" } | { kind: "found"; t: PublicTracking };

async function lookup(n?: string): Promise<Lookup> {
  if (!n) return { kind: "none" };
  const tn = n.replace(/\s+/g, "").toUpperCase();
  if (!isValidTrackingFormat(tn)) return { kind: "invalid" };
  if (!hit(`track:${await clientIp()}`, 40, 60_000)) return { kind: "limited" };
  if (!isFirebaseConfigured()) return { kind: "down" };
  try {
    const t = await trackPublic(tn);
    return t ? { kind: "found", t } : { kind: "notfound" };
  } catch (e) {
    console.error("[track]", e);
    return { kind: "down" };
  }
}

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { n } = await searchParams;
  const r = await lookup(n);
  return (
    <>
      <PageHeader eyebrow="Tracking" title="Where is my shipment?" lead="Every milestone so far, the route and the estimated delivery date, from one number.">
        <div className="max-w-xl">
          <TrackBox tone="plain" defaultValue={n ?? ""} autoFocus={!n} />
        </div>
      </PageHeader>
      <section className="wrap pb-28" aria-live="polite">
        {r.kind === "invalid" && (
          <Notice icon={<SearchX className="size-5" />} title="That doesn't look like one of our tracking numbers">
            Tracking numbers are TW followed by 11 digits, for example TW 1234567890 5. Check for a missing or swapped digit.
          </Notice>
        )}
        {r.kind === "notfound" && (
          <Notice icon={<SearchX className="size-5" />} title="No shipment with that number">
            The number is valid but we have no shipment under it. If you booked today it may not be active yet.{" "}
            <Link href="/contact" className="link-u font-semibold text-ink">Contact us</Link> and we&rsquo;ll check.
          </Notice>
        )}
        {r.kind === "limited" && <Notice icon={<AlertTriangle className="size-5" />} title="Too many lookups">Please wait a minute and try again.</Notice>}
        {r.kind === "down" && <Notice icon={<AlertTriangle className="size-5" />} title="Tracking is temporarily unavailable">Please try again in a few minutes.</Notice>}
        {r.kind === "found" && <Result t={r.t} />}
      </section>
    </>
  );
}

function Notice({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div role="alert" className="flex max-w-2xl gap-4 border-l-2 border-accent py-1 pl-5">
      <span className="mt-0.5 shrink-0 text-accent">{icon}</span>
      <div>
        <h2 className="font-semibold tracking-[-0.01em]">{title}</h2>
        <p className="t-body mt-1 text-[0.95rem]">{children}</p>
      </div>
    </div>
  );
}

function Result({ t }: { t: PublicTracking }) {
  const points: MapPoint[] = [];
  if (t.origin.lat != null && t.origin.lng != null) points.push({ lat: t.origin.lat, lng: t.origin.lng, label: t.origin.city, kind: "origin" });
  if (t.destination.lat != null && t.destination.lng != null) points.push({ lat: t.destination.lat, lng: t.destination.lng, label: t.destination.city, kind: "destination" });
  const latest = t.events[0];
  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
      <div className="card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="t-mono text-sm text-muted">{t.trackingNumber}</p>
          <ShipmentChip status={t.status} />
        </div>
        <h2 className="t-h2 mt-4">
          {t.origin.city} <span className="text-muted">→</span> {t.destination.city}
        </h2>
        <p className="t-small mt-1">
          {t.origin.countryName} to {t.destination.countryName} · {MODE_LABEL[t.mode]}
        </p>
        <div className="mt-8">
          <ProgressRail status={t.status} />
        </div>
        {t.status === "exception" && t.exceptionNote && (
          <p className="mt-6 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{t.exceptionNote}</p>
        )}
        <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-line pt-6 text-sm">
          <div>
            <dt className="text-muted">{t.deliveredAt ? "Delivered" : "Estimated delivery"}</dt>
            <dd className="mt-1 text-lg font-semibold tracking-[-0.02em]">
              {t.deliveredAt ? fmtDate(t.deliveredAt) : t.estimatedDelivery ? fmtDate(t.estimatedDelivery) : "Confirmed once in transit"}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Last update</dt>
            <dd className="mt-1 font-medium">{latest ? fmtDateTime(latest.at) : fmtDateTime(t.updatedAt)}</dd>
          </div>
        </dl>
        <h3 className="t-eyebrow mb-5 mt-10">History</h3>
        <Timeline events={t.events} />
      </div>
      <div className="lg:sticky lg:top-28 lg:self-start">
        {points.length ? (
          <StaticRouteMap points={points} mode={t.mode} className="h-[360px] lg:h-[520px]" />
        ) : (
          <p className="card p-6 text-sm text-muted">Map unavailable: one of the locations was entered manually.</p>
        )}
      </div>
    </div>
  );
}
