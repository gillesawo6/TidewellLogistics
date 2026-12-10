import { AlertTriangle, Check, CircleDot } from "lucide-react";
import { code128Svg } from "@/lib/barcode";
import { buildMilestones, nextMilestone } from "@/lib/journey";
import { HANDLING_LABEL, MODE_LABEL, SHIPMENT_TYPE_LABEL, type Handling } from "@/lib/domain";
import type { PublicTracking } from "@/lib/server/shipments";
import { fmtDate, fmtDateTime } from "@/lib/site";

/* ───────── Identity ───────── */

/** Code 128 of the tracking number, the same one customers type and staff scan. */
export function Barcode({ value }: { value: string }) {
  // value is a validated tracking number (TW + 11 digits), so the generated SVG contains no user text.
  const { svg, width, height } = code128Svg(value, { module: 2, height: 56 });
  return (
    // Scales with its box (never wider than it), up to 300px; the SVG keeps its proportions and quiet zones.
    <figure className="w-full max-w-[300px]">
      <div className="w-full" style={{ aspectRatio: `${width} / ${height}` }} dangerouslySetInnerHTML={{ __html: svg.replace(/width="\d+" height="\d+"/, 'width="100%" height="100%"') }} />
      <figcaption className="t-mono mt-1 text-center text-xs tracking-[0.2em] text-ink-2">{value}</figcaption>
    </figure>
  );
}

/* ───────── Milestones ───────── */

export function Milestones({ t }: { t: PublicTracking }) {
  const international = t.origin.countryCode !== t.destination.countryCode;
  const ms = buildMilestones(t.status, t.events, international);
  const next = nextMilestone(ms);
  const dot = (state: string) =>
    state === "done" ? <span className="grid size-6 place-items-center rounded-full bg-ink text-white"><Check aria-hidden className="size-3.5" strokeWidth={3} /></span>
    : state === "current" ? <span className="grid size-6 place-items-center rounded-full bg-accent text-white shadow-[0_0_0_5px_var(--color-accent-soft)]"><CircleDot aria-hidden className="size-3.5" /></span>
    : state === "flag" ? <span className="grid size-6 place-items-center rounded-full bg-danger text-white"><AlertTriangle aria-hidden className="size-3.5" /></span>
    : <span className="grid size-6 place-items-center"><span className="size-2.5 rounded-full border-2 border-line bg-surface" /></span>;
  const stateText = { done: "completed", current: "current", upcoming: "not reached yet", flag: "attention" } as const;
  return (
    <div>
      <ol className="grid gap-0 2xl:auto-cols-fr 2xl:grid-flow-col print:auto-cols-fr print:grid-flow-col" aria-label="Shipment progress">
        {ms.map((m, i) => (
          <li key={m.status} className="relative grid grid-cols-[24px_1fr] gap-3 pb-4 2xl:block 2xl:pb-0 2xl:pr-2 print:block print:pb-0 print:pr-2">
            {i < ms.length - 1 && (
              <span aria-hidden className={`absolute left-[11px] top-7 bottom-0 w-px 2xl:left-7 2xl:right-0 2xl:top-[11px] 2xl:bottom-auto 2xl:h-px 2xl:w-auto print:left-7 print:right-0 print:top-[11px] print:bottom-auto print:h-px print:w-auto ${m.state === "done" ? "bg-ink" : "bg-line"}`} />
            )}
            <span className="relative">{dot(m.state)}</span>
            <div className="2xl:mt-2.5 print:mt-2.5">
              <p className={`text-sm leading-tight ${m.state === "upcoming" ? "text-muted" : "font-semibold"} ${m.state === "flag" ? "text-danger" : ""}`}>
                {m.label}<span className="sr-only"> ({stateText[m.state]})</span>
              </p>
              {m.at && <p className="mt-0.5 text-xs text-muted">{fmtDate(m.at, { day: "numeric", month: "short" })}</p>}
            </div>
          </li>
        ))}
      </ol>
      {next && t.status !== "cancelled" && <p className="t-small mt-3">Next expected step: <span className="font-semibold text-ink">{next.label}</span></p>}
    </div>
  );
}

/* ───────── Information record ───────── */

const Item = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-xs text-muted">{k}</dt>
    <dd className="mt-0.5 break-words font-medium">{v}</dd>
  </div>
);

export function RecordSections({ t }: { t: PublicTracking }) {
  const c = t.cargo;
  const qty = c.quantity;
  const dims = c.lengthCm && c.widthCm && c.heightCm ? { l: c.lengthCm, w: c.widthCm, h: c.heightCm } : null;
  const volume = dims && qty ? (dims.l * dims.w * dims.h * qty) / 1e6 : null;
  const transport = ([["Carrier", t.transport.carrier], ["Vessel / flight / vehicle", t.transport.voyage], ["Container", t.transport.container], ["Waybill / bill of lading", t.transport.waybill]] as const).filter(([, v]) => v);
  const customsEvents = t.events.filter((e) => e.status === "customs");
  const international = t.origin.countryCode !== t.destination.countryCode;
  const showHandling = t.handling.length > 0 || customsEvents.length > 0;

  return (
    <div className="space-y-8">
      <section aria-labelledby="rec-h" className="print:break-inside-avoid">
        <h3 id="rec-h" className="t-eyebrow mb-4">Shipment record</h3>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
          <Item k="Tracking number" v={<span className="t-mono">{t.trackingNumber}</span>} />
          <Item k="Reference" v={<span className="t-mono">{t.reference}</span>} />
          <Item k="Booked" v={fmtDate(t.createdAt)} />
          <Item k="Service" v={MODE_LABEL[t.mode]} />
          <Item k="Shipment type" v={SHIPMENT_TYPE_LABEL[t.shipmentType] ?? "—"} />
          <Item k={t.deliveredAt ? "Delivered" : "Estimated delivery"} v={t.deliveredAt ? fmtDateTime(t.deliveredAt) : t.estimatedDelivery ? fmtDate(t.estimatedDelivery) : "Not confirmed yet"} />
        </dl>
      </section>

      <section aria-label="Sender and recipient" className="grid gap-6 border-t border-line pt-6 sm:grid-cols-2 print:break-inside-avoid">
        <div>
          <h3 className="t-eyebrow mb-3">From</h3>
          {t.sender && <p className="font-semibold">{t.sender}</p>}
          <p className="text-sm">{t.origin.city}</p>
          <p className="t-small">{t.origin.countryName}</p>
        </div>
        <div>
          <h3 className="t-eyebrow mb-3">To</h3>
          {t.recipient && <p className="font-semibold">{t.recipient}</p>}
          <p className="text-sm">{t.destination.city}</p>
          <p className="t-small">{t.destination.countryName}</p>
        </div>
        <p className="text-xs text-muted sm:col-span-2">Names are shortened and street addresses and contact details are left out, because anyone with the tracking number can open this page.</p>
      </section>

      {(qty || c.weightKg || dims) && (
        <section aria-labelledby="pkg-h" className="border-t border-line pt-6 print:break-inside-avoid">
          <h3 id="pkg-h" className="t-eyebrow mb-4">Packages</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="pb-2 font-medium">Type</th>
                  <th className="pb-2 text-right font-medium">Packages</th>
                  <th className="pb-2 text-right font-medium">Size each (cm)</th>
                  <th className="pb-2 text-right font-medium">Weight</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-line">
                  <td className="py-2.5">{SHIPMENT_TYPE_LABEL[t.shipmentType] ?? "—"}</td>
                  <td className="t-num py-2.5 text-right">{qty ?? "—"}</td>
                  <td className="t-num py-2.5 text-right">{dims ? `${dims.l} × ${dims.w} × ${dims.h}` : "Not declared"}</td>
                  <td className="t-num py-2.5 text-right">{c.weightKg ? `${c.weightKg.toLocaleString("en-GB")} kg total` : "—"}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-4 rounded-xl bg-surface-2/60 px-4 py-3 text-sm print:bg-transparent print:px-0">
            <Item k="Total packages" v={qty ?? "—"} />
            <Item k="Gross weight" v={c.weightKg ? `${c.weightKg.toLocaleString("en-GB")} kg` : "—"} />
            <Item k="Total volume" v={volume != null ? `${volume.toLocaleString("en-GB", { maximumFractionDigits: 3 })} m³` : "Not declared"} />
          </dl>
          <p className="mt-2 text-xs text-muted">As declared at booking: weight is for the whole consignment, size is per package.</p>
        </section>
      )}

      {showHandling && (
        <section aria-labelledby="hand-h" className="border-t border-line pt-6 print:break-inside-avoid">
          <h3 id="hand-h" className="t-eyebrow mb-4">Handling and customs</h3>
          {t.handling.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Handling instructions">
              {t.handling.map((h) => <li key={h} className="chip chip-warn">{HANDLING_LABEL[h as Handling]}</li>)}
            </ul>
          )}
          {customsEvents.length > 0 && (
            <p className="mt-3 text-sm">
              <span className="font-semibold">Customs:</span> {customsEvents[0].title}
              <span className="t-small"> · {fmtDateTime(customsEvents[0].at)}{customsEvents[0].location ? ` · ${customsEvents[0].location}` : ""}</span>
            </p>
          )}
          {customsEvents.length === 0 && international && <p className="t-small mt-3">International shipment: customs clearance applies at the border.</p>}
        </section>
      )}

      {transport.length > 0 && (
        <section aria-labelledby="tr-h" className="border-t border-line pt-6 print:break-inside-avoid">
          <h3 id="tr-h" className="t-eyebrow mb-4">Carrier and transport</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            {transport.map(([k, v]) => <Item key={k} k={k} v={<span className="t-mono">{v}</span>} />)}
          </dl>
        </section>
      )}
    </div>
  );
}

/* ───────── Print route diagram ───────── */

/**
 * A plain route diagram for print when the interactive map isn't available: the recorded points projected onto a
 * box, joined in order. No basemap, and labelled as a diagram.
 */
export function RouteDiagram({ t }: { t: PublicTracking }) {
  type P = { lat: number; lng: number; label: string; kind: "origin" | "destination" | "checkpoint" };
  const pts: P[] = [];
  const has = (p: { lat: number | null; lng: number | null }) => p.lat != null && p.lng != null;
  if (has(t.origin)) pts.push({ lat: t.origin.lat!, lng: t.origin.lng!, label: t.origin.city, kind: "origin" });
  [...t.events].sort((a, b) => a.at.localeCompare(b.at)).forEach((e) => {
    if (e.lat == null || e.lng == null) return;
    if (pts.some((p) => Math.abs(p.lat - e.lat!) < 1e-4 && Math.abs(p.lng - e.lng!) < 1e-4)) return;
    pts.push({ lat: e.lat, lng: e.lng, label: (e.location ?? "").split(",")[0], kind: "checkpoint" });
  });
  if (has(t.destination)) pts.push({ lat: t.destination.lat!, lng: t.destination.lng!, label: t.destination.city, kind: "destination" });
  if (pts.length < 2) return <p className="text-sm text-muted">Not enough mapped locations to draw the route.</p>;
  const W = 640, H = 260, pad = 48;
  const xs = pts.map((p) => p.lng), ys = pts.map((p) => p.lat);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min((W - 2 * pad) / Math.max(x1 - x0, 0.01), (H - 2 * pad) / Math.max(y1 - y0, 0.01));
  const ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2;
  const X = (lng: number) => ox + (lng - x0) * s, Y = (lat: number) => H - (oy + (lat - y0) * s);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg border border-line" role="img" aria-label={`Route diagram from ${t.origin.city} to ${t.destination.city}`}>
        <polyline points={pts.map((p) => `${X(p.lng)},${Y(p.lat)}`).join(" ")} fill="none" stroke="#b8532a" strokeWidth="2.5" strokeDasharray={t.status === "delivered" ? undefined : "6 5"} />
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={X(p.lng)} cy={Y(p.lat)} r={p.kind === "checkpoint" ? 4.5 : 6.5} fill={p.kind === "origin" ? "#0e1726" : p.kind === "destination" ? "#b8532a" : "#1f4e5f"} stroke="#fff" strokeWidth="2" />
            <text x={X(p.lng)} y={Y(p.lat) - 11} textAnchor="middle" fontSize="12" fontWeight={p.kind === "checkpoint" ? 400 : 700} fill="#0e1726">{p.label}</text>
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 text-xs text-muted">Diagram of recorded points in order, not to scale; not a calculated route.</figcaption>
    </figure>
  );
}
