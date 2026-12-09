"use client";

import { useEffect, useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { LocationFields } from "@/components/forms/LocationFields";
import { createShipmentAction } from "@/app/admin/actions";
import { MODES, MODE_LABEL, SHIPMENT_TYPES, SHIPMENT_TYPE_LABEL, type Place } from "@/lib/domain";

export function NewShipmentForm() {
  const [v, setV] = useState({ customerEmail: "", customerName: "", customerPhone: "", recipientName: "", recipientPhone: "", recipientEmail: "", note: "", mode: "sea", shipmentType: "fcl", pickupAddress: "", deliveryAddress: "", estimatedDelivery: "", description: "", quantity: "1", weightKg: "", lengthCm: "", widthCm: "", heightCm: "" });
  const [origin, setOrigin] = useState<Place | null>(null);
  const [destination, setDestination] = useState<Place | null>(null);
  // One id per form, made in the browser after mount: the server turns a second submission into a no-op.
  const [requestId, setRequestId] = useState("");
  useEffect(() => setRequestId(crypto.randomUUID().replace(/-/g, "")), []);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const payload = JSON.stringify({
    requestId, customerPhone: v.customerPhone, note: v.note,
    recipient: { name: v.recipientName, phone: v.recipientPhone, email: v.recipientEmail },
    customerEmail: v.customerEmail, customerName: v.customerName, mode: v.mode, shipmentType: v.shipmentType, origin, destination,
    pickupAddress: v.pickupAddress, deliveryAddress: v.deliveryAddress, estimatedDelivery: v.estimatedDelivery,
    cargo: { description: v.description, quantity: v.quantity, weightKg: v.weightKg, lengthCm: v.lengthCm || null, widthCm: v.widthCm || null, heightCm: v.heightCm || null },
  });
  return (
    <ActionForm action={createShipmentAction} className="max-w-4xl space-y-8">
      {(st) => {
        const e = st?.fields ?? {};
        const F = ({ k, label, type = "text", hint }: { k: keyof typeof v; label: string; type?: string; hint?: string }) => (
          <div>
            <label className="label" htmlFor={k}>{label}</label>
            <input id={k} type={type} className="input" value={v[k]} onChange={set(k)} aria-invalid={!!(e[k] || e[`cargo.${k}`] || e[recipientKey(k)])} />
            {(e[k] || e[`cargo.${k}`] || e[recipientKey(k)]) ? <p className="err">{e[k] ?? e[`cargo.${k}`] ?? e[recipientKey(k)]}</p> : hint ? <p className="hint">{hint}</p> : null}
          </div>
        );
        return (
          <>
            <input type="hidden" name="payload" value={payload} />
            <section className="card grid gap-5 p-6 sm:grid-cols-2">
              <h2 className="font-semibold sm:col-span-2">Sender (the customer booking)</h2>
              {F({ k: "customerName", label: "Name or company" })}
              {F({ k: "customerEmail", label: "Email", type: "email", hint: "Booking and tracking emails go here" })}
              {F({ k: "customerPhone", label: "Phone (optional)", type: "tel" })}
            </section>
            <section className="card grid gap-5 p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <h2 className="font-semibold">Recipient</h2>
                <p className="t-small mt-1">Optional. Kept internal; public tracking never shows names or contact details.</p>
              </div>
              {F({ k: "recipientName", label: "Name or company" })}
              {F({ k: "recipientPhone", label: "Phone", type: "tel" })}
              {F({ k: "recipientEmail", label: "Email", type: "email" })}
            </section>
            <section className="card grid gap-5 p-6 sm:grid-cols-2">
              <h2 className="font-semibold sm:col-span-2">Route</h2>
              <div>
                <label className="label" htmlFor="mode">Method</label>
                <select id="mode" className="input" value={v.mode} onChange={set("mode")}>{MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}</select>
              </div>
              <div>
                <label className="label" htmlFor="stype">Shipment type</label>
                <select id="stype" className="input" value={v.shipmentType} onChange={set("shipmentType")}>{SHIPMENT_TYPES.map((m) => <option key={m} value={m}>{SHIPMENT_TYPE_LABEL[m]}</option>)}</select>
              </div>
              <div className="sm:col-span-2"><LocationFields legend="Origin" value={origin} onChange={setOrigin} errors={{ country: e["origin.countryCode"], city: e["origin.city"] }} /></div>
              <div className="sm:col-span-2"><LocationFields legend="Destination" value={destination} onChange={setDestination} errors={{ country: e["destination.countryCode"], city: e["destination.city"] }} /></div>
              {F({ k: "pickupAddress", label: "Pickup address" })}
              {F({ k: "deliveryAddress", label: "Delivery address" })}
              {F({ k: "estimatedDelivery", label: "Estimated delivery", type: "date", hint: "Leave empty until confirmed" })}
            </section>
            <section className="card grid gap-5 p-6 sm:grid-cols-3">
              <h2 className="font-semibold sm:col-span-3">Cargo</h2>
              <div className="sm:col-span-3">{F({ k: "description", label: "Description" })}</div>
              {F({ k: "quantity", label: "Packages" })}
              {F({ k: "weightKg", label: "Weight (kg)" })}
              <div />
              {F({ k: "lengthCm", label: "Length (cm)" })}
              {F({ k: "widthCm", label: "Width (cm)" })}
              {F({ k: "heightCm", label: "Height (cm)" })}
            </section>
            <section className="card p-6">
              <label className="label" htmlFor="note">Operational note (internal)</label>
              <textarea id="note" className="input" value={v.note} onChange={set("note")} maxLength={2000} placeholder="Handling instructions, booking context, anything the team should know" />
            </section>
            {e.requestId && <p role="alert" className="err">{e.requestId}</p>}
            <SubmitButton className="btn btn-accent btn-lg" pendingText="Creating…">Create shipment and tracking number</SubmitButton>
          </>
        );
      }}
    </ActionForm>
  );
}

/** Maps the flat recipient inputs to the nested field names the server reports errors on. */
const recipientKey = (k: string) => (k.startsWith("recipient") ? `recipient.${k.slice(9).toLowerCase()}` : k);
