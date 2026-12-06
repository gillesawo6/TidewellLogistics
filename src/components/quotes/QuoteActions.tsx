"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";

/** Accept / decline / book controls. Every action hits the server, which re-checks ownership and status. */
export function QuoteActions({ id, status, token, shipment }: { id: string; status: string; token?: string | null; shipment?: { id: string; trackingNumber: string } | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | string>(null);
  const [error, setError] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [booked, setBooked] = useState<{ id: string; trackingNumber: string } | null>(shipment ?? null);

  async function call(path: string, body: object, label: string) {
    setBusy(label);
    setError(null);
    try {
      const r = await fetch(`/api/quotes/${id}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, token: token ?? undefined }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "That didn't work.");
      return j;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  }

  if (booked)
    return (
      <div className="rounded-2xl bg-ok-soft p-5">
        <p className="flex items-center gap-2 font-semibold text-ok">
          <Check className="size-4" aria-hidden /> Shipment booked
        </p>
        <p className="mt-1 text-sm text-ink-2">
          Tracking number <span className="t-mono font-semibold text-ink">{booked.trackingNumber}</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/track?n=${booked.trackingNumber}`} className="btn btn-primary btn-sm">Track shipment</Link>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      {status === "quoted" && !declining && (
        <div className="flex flex-wrap gap-3">
          <button
            className="btn btn-accent btn-lg"
            disabled={!!busy}
            onClick={async () => {
              if (await call("decision", { decision: "accepted" }, "accept")) router.refresh();
            }}
          >
            {busy === "accept" ? "Accepting…" : "Accept quotation"}
          </button>
          <button className="btn btn-secondary btn-lg" disabled={!!busy} onClick={() => setDeclining(true)}>
            Decline
          </button>
        </div>
      )}
      {status === "quoted" && declining && (
        <div className="space-y-3">
          <label htmlFor="reason" className="label">Why are you declining? <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="reason" className="input" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex gap-2">
            <button
              className="btn btn-danger"
              disabled={!!busy}
              onClick={async () => {
                if (await call("decision", { decision: "declined", reason }, "decline")) router.refresh();
              }}
            >
              {busy === "decline" ? "Declining…" : "Decline quotation"}
            </button>
            <button className="btn btn-ghost" onClick={() => setDeclining(false)}>Cancel</button>
          </div>
        </div>
      )}
      {status === "accepted" && (
        <div>
          <p className="t-body mb-3">You accepted this quotation. Book it now to get a shipment reference and tracking number.</p>
          <button
            className="btn btn-accent btn-lg"
            disabled={!!busy}
            onClick={async () => {
              const j = await call("book", {}, "book");
              if (j) {
                setBooked({ id: j.shipmentId, trackingNumber: j.trackingNumber });
                router.refresh();
              }
            }}
          >
            {busy === "book" ? "Booking…" : "Book this shipment"} <ArrowRight className="arrow size-4" aria-hidden />
          </button>
        </div>
      )}
      {error && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}
