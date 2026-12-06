"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { LocationFields } from "@/components/forms/LocationFields";
import { createShipmentAction } from "@/app/admin/actions";
import { MODES, MODE_LABEL, SHIPMENT_TYPES, SHIPMENT_TYPE_LABEL, type Place } from "@/lib/domain";

export function NewShipmentForm() {
  const [v, setV] = useState({ customerEmail: "", customerName: "", mode: "sea", shipmentType: "fcl", pickupAddress: "", deliveryAddress: "", estimatedDelivery: "", description: "", quantity: "1", weightKg: "", lengthCm: "", widthCm: "", heightCm: "" });
  const [origin, setOrigin] = useState<Place | null>(null);
  const [destination, setDestination] = useState<Place | null>(null);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const payload = JSON.stringify({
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
            <input id={k} type={type} className="input" value={v[k]} onChange={set(k)} aria-invalid={!!e[k] || !!e[`cargo.${k}`]} />
            {(e[k] || e[`cargo.${k}`]) ? <p className="err">{e[k] ?? e[`cargo.${k}`]}</p> : hint ? <p className="hint">{hint}</p> : null}
          </div>
        );
        return (
          <>
            <input type="hidden" name="payload" value={payload} />
            <section className="card grid gap-5 p-6 sm:grid-cols-2">
              <h2 className="font-semibold sm:col-span-2">Customer</h2>
              {F({ k: "customerEmail", label: "Customer email", type: "email", hint: "Linked to their portal account if one exists" })}
              {F({ k: "customerName", label: "Customer name" })}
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
            <SubmitButton className="btn btn-accent btn-lg" pendingText="Creating…">Create shipment and tracking number</SubmitButton>
          </>
        );
      }}
    </ActionForm>
  );
}
