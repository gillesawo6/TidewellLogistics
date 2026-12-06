import { MODE_LABEL, SHIPMENT_TYPE_LABEL, type Quote } from "@/lib/domain";
import { fmtDate, fmtDateTime, fmtMoney } from "@/lib/site";
import { QuoteChip } from "@/components/ui/Status";
import { StaticRouteMap } from "@/components/map/MapClient";
import { QuoteActions } from "./QuoteActions";
import type { MapPoint } from "@/components/map/RouteMap";

const STATUS_NOTE: Record<string, string> = {
  submitted: "We received your request and will price it from our current rate cards. The quotation will arrive by email.",
  in_review: "A coordinator is pricing your request.",
  declined: "You declined this quotation.",
  expired: "This quotation expired. Request a new one and we'll re-price it.",
  cancelled: "This request was cancelled.",
};

export function QuoteView({ q, token, shipment }: { q: Quote; token?: string | null; shipment?: { id: string; trackingNumber: string } | null }) {
  const pts: MapPoint[] = [];
  if (q.origin.lat != null && q.origin.lng != null) pts.push({ lat: q.origin.lat, lng: q.origin.lng, label: q.origin.city, kind: "origin" });
  if (q.destination.lat != null && q.destination.lng != null) pts.push({ lat: q.destination.lat, lng: q.destination.lng, label: q.destination.city, kind: "destination" });
  const qt = q.quotation;
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-6">
        <div className="card p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="t-mono text-sm text-muted">{q.reference}</p>
            <QuoteChip status={q.status} />
          </div>
          <h2 className="t-h2 mt-4">
            {q.origin.city} <span className="text-muted">→</span> {q.destination.city}
          </h2>
          <p className="t-small mt-1">
            {MODE_LABEL[q.mode]} · {SHIPMENT_TYPE_LABEL[q.shipmentType]} · requested {fmtDate(q.createdAt)}
          </p>

          {qt && ["quoted", "accepted", "booked", "declined", "expired"].includes(q.status) ? (
            <div className="mt-8">
              <table className="w-full text-[0.95rem]">
                <caption className="sr-only">Quotation charges</caption>
                <tbody>
                  {qt.lines.map((l, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="py-3 pr-4 text-ink-2">{l.label}</td>
                      <td className="t-num py-3 text-right font-medium">{fmtMoney(l.amount, qt.currency)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-ink">
                    <th scope="row" className="py-4 text-left font-semibold">Total</th>
                    <td className="t-num py-4 text-right text-2xl font-semibold tracking-[-0.03em]">{fmtMoney(qt.total, qt.currency)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="t-small mt-2">
                Valid until {fmtDate(qt.validUntil)}
                {qt.transitNote ? ` · ${qt.transitNote}` : ""}
              </p>
              {qt.notes && <p className="t-body mt-4 whitespace-pre-line rounded-2xl bg-surface-2/60 p-4 text-[0.95rem]">{qt.notes}</p>}
              <div className="mt-8">
                <QuoteActions id={q.id} status={q.status} token={token} shipment={shipment} />
              </div>
            </div>
          ) : (
            <p className="t-body mt-8 rounded-2xl bg-surface-2/60 p-5">{STATUS_NOTE[q.status] ?? ""}</p>
          )}
        </div>

        <dl className="card divide-y divide-line text-[0.95rem]">
          {[
            ["Cargo", `${q.cargo.quantity} × ${q.cargo.description}`],
            ["Weight", `${q.cargo.weightKg} kg`],
            ["Dimensions", q.cargo.lengthCm ? `${q.cargo.lengthCm} × ${q.cargo.widthCm} × ${q.cargo.heightCm} cm` : "Not given"],
            ["Pickup", `${q.pickupAddress}, ${q.origin.city}, ${q.origin.countryName}`],
            ["Delivery", `${q.deliveryAddress}, ${q.destination.city}, ${q.destination.countryName}`],
            ["Documents", q.documents.length ? q.documents.map((d) => d.name).join(", ") : "None"],
            ...(q.decisionAt ? [["Decision", `${q.status === "declined" ? "Declined" : "Accepted"} ${fmtDateTime(q.decisionAt)}`]] : []),
          ].map(([k, v]) => (
            <div key={k} className="grid grid-cols-[110px_1fr] gap-4 px-6 py-3.5">
              <dt className="text-muted">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="lg:sticky lg:top-28 lg:self-start">{pts.length > 0 && <StaticRouteMap points={pts} mode={q.mode} className="h-[340px] lg:h-[480px]" />}</div>
    </div>
  );
}
