"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { addEventAction, editEventAction, updateShipmentAction, uploadShipmentDocAction } from "@/app/admin/actions";
import { HANDLING, HANDLING_LABEL, SHIPMENT_STATUS_LABEL, nextStatuses, type Handling, type ShipmentStatus, type TransportRefs } from "@/lib/domain";

const DEFAULT_TITLE: Record<ShipmentStatus, string> = {
  created: "Shipment created", awaiting_pickup: "Awaiting pickup", picked_up: "Picked up from sender", processing: "Processed at our facility",
  in_transit: "In transit", customs: "Customs clearance in progress", out_for_delivery: "Out for delivery", delivered: "Delivered", exception: "Delay reported",
  on_hold: "Shipment on hold", cancelled: "Shipment cancelled",
};

const toLocalInput = (iso: string) => new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function EventForm({ id, current, origin, destination }: { id: string; current: ShipmentStatus; origin: string; destination: string }) {
  const nowLocal = () => toLocalInput(new Date().toISOString());
  const options = nextStatuses(current);
  const [status, setStatus] = useState<ShipmentStatus>(current);
  const [title, setTitle] = useState(DEFAULT_TITLE[current]);
  const [at, setAt] = useState(nowLocal);
  if (!options.length) return <p className="t-small">This shipment is cancelled and closed to further updates.</p>;
  return (
    <ActionForm action={addEventAction} success="Tracking update posted" className="space-y-4" resetOnSuccess>
      {(st) => (
        <>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="at" value={at ? new Date(at).toISOString() : ""} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ev-status">Status</label>
              <select id="ev-status" name="status" className="input" value={status} onChange={(e) => { const s = e.target.value as ShipmentStatus; setStatus(s); setTitle(DEFAULT_TITLE[s]); }}>
                {options.map((s) => <option key={s} value={s}>{s === current ? `${SHIPMENT_STATUS_LABEL[s]} (no change)` : SHIPMENT_STATUS_LABEL[s]}</option>)}
              </select>
              <p className="hint">Only the steps allowed from &ldquo;{SHIPMENT_STATUS_LABEL[current]}&rdquo; are listed.</p>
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
              <p className="hint">&ldquo;City, Country&rdquo; places it on the operations map.</p>
              <datalist id="ev-places"><option value={origin} /><option value={destination} /></datalist>
            </div>
            <div>
              <label className="label" htmlFor="ev-desc">Details</label>
              <input id="ev-desc" name="description" className="input" placeholder={status === "exception" || status === "on_hold" ? "Reason and the new expected date" : "Optional"} />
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

export function DetailsForm({ id, v, handling, transport }: { id: string; v: { estimatedDelivery: string; deliveryAddress: string; pickupAddress: string; customerEmail: string; customerPhone: string; recipientName: string; recipientPhone: string; recipientEmail: string }; handling: Handling[]; transport: TransportRefs }) {
  const field = (name: keyof typeof v, label: string, type = "text", err?: string) => (
    <div>
      <label className="label" htmlFor={`sd-${name}`}>{label}</label>
      <input id={`sd-${name}`} name={name} type={type} className="input" defaultValue={v[name]} aria-invalid={!!err} />
      {err && <p className="err">{err}</p>}
    </div>
  );
  return (
    <ActionForm action={updateShipmentAction} className="space-y-4">
      {(st) => (
        <>
          <input type="hidden" name="id" value={id} />
          <div>
            <label className="label" htmlFor="sd-cust">Customer email</label>
            <input id="sd-cust" name="customerEmail" type="email" className="input" defaultValue={v.customerEmail} aria-invalid={!!st?.fields?.customerEmail} />
            {st?.fields?.customerEmail ? <p className="err">{st.fields.customerEmail}</p> : <p className="hint">Booking and tracking emails go to this address.</p>}
          </div>
          {field("customerPhone", "Sender phone", "tel", st?.fields?.customerPhone)}
          <fieldset className="space-y-4 rounded-2xl border border-line p-4">
            <legend className="px-1 text-sm font-semibold">Recipient (internal)</legend>
            {field("recipientName", "Name or company", "text", st?.fields?.recipientName)}
            {field("recipientPhone", "Phone", "tel", st?.fields?.recipientPhone)}
            {field("recipientEmail", "Email", "email", st?.fields?.recipientEmail)}
          </fieldset>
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
          <fieldset className="space-y-3 rounded-2xl border border-line p-4">
            <legend className="px-1 text-sm font-semibold">Shown on public tracking</legend>
            <p className="text-xs text-muted">Handling instructions and transport references appear on the customer&rsquo;s tracking dossier. Leave blank what doesn&rsquo;t apply.</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              {HANDLING.map((h) => (
                <label key={h} className="flex min-h-9 items-center gap-2 text-sm">
                  <input type="checkbox" name="handling" value={h} defaultChecked={handling.includes(h)} className="size-4 accent-[var(--color-ink)]" /> {HANDLING_LABEL[h]}
                </label>
              ))}
            </div>
            {([["carrier", "Carrier"], ["voyage", "Vessel, flight or vehicle ref."], ["container", "Container number"], ["waybill", "Air waybill / bill of lading"]] as const).map(([k, label]) => (
              <div key={k}>
                <label className="label" htmlFor={`sd-${k}`}>{label}</label>
                <input id={`sd-${k}`} name={k} className="input" defaultValue={transport[k] ?? ""} maxLength={80} />
              </div>
            ))}
          </fieldset>
          <SubmitButton className="btn btn-secondary">Save details</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function UploadForm({ id }: { id: string }) {
  return (
    <ActionForm action={uploadShipmentDocAction} success="File uploaded successfully" resetOnSuccess className="space-y-3">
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

/** Corrects the text, place or time of a posted update. Its status stays as posted. */
export function EditEventForm({ id, ev }: { id: string; ev: { id: string; status: ShipmentStatus; title: string; description?: string | null; location?: string | null; at: string } }) {
  const [at, setAt] = useState(() => toLocalInput(ev.at));
  return (
    <details className="group mt-2">
      <summary className="inline-flex min-h-9 cursor-pointer items-center text-xs font-semibold text-muted hover:text-ink">Correct this update</summary>
      <ActionForm action={editEventAction} success="Tracking update corrected" className="mt-3 space-y-3 rounded-2xl bg-surface-2/60 p-4">
        {(st) => (
          <>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="eventId" value={ev.id} />
            <input type="hidden" name="at" value={at ? new Date(at).toISOString() : ""} />
            <p className="text-xs text-muted">Status stays &ldquo;{SHIPMENT_STATUS_LABEL[ev.status]}&rdquo;. To change status, post a new update.</p>
            <div>
              <label className="label" htmlFor={`ee-t-${ev.id}`}>Headline</label>
              <input id={`ee-t-${ev.id}`} name="title" className="input" defaultValue={ev.title} aria-invalid={!!st?.fields?.title} />
              {st?.fields?.title && <p className="err">{st.fields.title}</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor={`ee-l-${ev.id}`}>Location</label>
                <input id={`ee-l-${ev.id}`} name="location" className="input" defaultValue={ev.location ?? ""} />
              </div>
              <div>
                <label className="label" htmlFor={`ee-a-${ev.id}`}>When</label>
                <input id={`ee-a-${ev.id}`} type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor={`ee-d-${ev.id}`}>Details</label>
              <input id={`ee-d-${ev.id}`} name="description" className="input" defaultValue={ev.description ?? ""} />
            </div>
            <SubmitButton className="btn btn-secondary btn-sm" pendingText="Saving…">Save correction</SubmitButton>
          </>
        )}
      </ActionForm>
    </details>
  );
}
