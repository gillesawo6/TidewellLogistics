"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { addEventAction, updateShipmentAction, uploadShipmentDocAction } from "@/app/admin/actions";
import { SHIPMENT_STATUSES, SHIPMENT_STATUS_LABEL, type ShipmentStatus } from "@/lib/domain";

const DEFAULT_TITLE: Record<ShipmentStatus, string> = {
  created: "Shipment created", awaiting_pickup: "Awaiting pickup", picked_up: "Picked up from sender", processing: "Processed at our facility",
  in_transit: "In transit", customs: "Customs clearance in progress", out_for_delivery: "Out for delivery", delivered: "Delivered", exception: "Delay reported",
};

export function EventForm({ id, current, origin, destination }: { id: string; current: ShipmentStatus; origin: string; destination: string }) {
  const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [status, setStatus] = useState<ShipmentStatus>(current);
  const [title, setTitle] = useState(DEFAULT_TITLE[current]);
  const [at, setAt] = useState(nowLocal);
  return (
    <ActionForm action={addEventAction} success="Update posted to tracking." className="space-y-4" resetOnSuccess>
      {(st) => (
        <>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="at" value={at ? new Date(at).toISOString() : ""} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ev-status">New status</label>
              <select id="ev-status" name="status" className="input" value={status} onChange={(e) => { const s = e.target.value as ShipmentStatus; setStatus(s); setTitle(DEFAULT_TITLE[s]); }}>
                {SHIPMENT_STATUSES.map((s) => <option key={s} value={s}>{SHIPMENT_STATUS_LABEL[s]}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="ev-at">When</label>
              <input id="ev-at" type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} aria-invalid={!!st?.fields?.at} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="ev-title">Headline shown to the customer</label>
            <input id="ev-title" name="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!st?.fields?.title} />
            {st?.fields?.title && <p className="err">{st.fields.title}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ev-loc">Location</label>
              <input id="ev-loc" name="location" className="input" list="ev-places" placeholder="City, country" />
              <datalist id="ev-places"><option value={origin} /><option value={destination} /></datalist>
            </div>
            <div>
              <label className="label" htmlFor="ev-desc">Details</label>
              <input id="ev-desc" name="description" className="input" placeholder={status === "exception" ? "Reason and the new expected date" : "Optional"} />
            </div>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" name="notify" defaultChecked className="size-5 accent-[var(--color-ink)]" /> Email the customer about this update
          </label>
          <SubmitButton className="btn btn-primary" pendingText="Posting…">Post update</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function DetailsForm({ id, v }: { id: string; v: { estimatedDelivery: string; deliveryAddress: string; pickupAddress: string; customerEmail: string } }) {
  return (
    <ActionForm action={updateShipmentAction} className="space-y-4">
      {(st) => (
        <>
          <input type="hidden" name="id" value={id} />
          <div>
            <label className="label" htmlFor="sd-cust">Customer email</label>
            <input id="sd-cust" name="customerEmail" type="email" className="input" defaultValue={v.customerEmail} aria-invalid={!!st?.fields?.customerEmail} />
            {st?.fields?.customerEmail ? <p className="err">{st.fields.customerEmail}</p> : <p className="hint">Changing it reassigns the shipment to that customer&rsquo;s portal.</p>}
          </div>
          <div>
            <label className="label" htmlFor="sd-eta">Estimated delivery</label>
            <input id="sd-eta" name="estimatedDelivery" type="date" className="input" defaultValue={v.estimatedDelivery} />
          </div>
          <div>
            <label className="label" htmlFor="sd-pick">Pickup address</label>
            <input id="sd-pick" name="pickupAddress" className="input" defaultValue={v.pickupAddress} />
          </div>
          <div>
            <label className="label" htmlFor="sd-del">Delivery address</label>
            <input id="sd-del" name="deliveryAddress" className="input" defaultValue={v.deliveryAddress} />
          </div>
          <SubmitButton className="btn btn-secondary">Save details</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function UploadForm({ id }: { id: string }) {
  return (
    <ActionForm action={uploadShipmentDocAction} success="Document uploaded." resetOnSuccess className="space-y-3">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <label className="label" htmlFor="up-file">Add a document</label>
          <input id="up-file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white" />
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" name="internal" className="size-5 accent-[var(--color-ink)]" /> Internal only (hidden from the customer)
          </label>
          <SubmitButton className="btn btn-secondary btn-sm" pendingText="Uploading…">Upload</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
