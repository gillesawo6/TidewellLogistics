"use client";

import { toast } from "@/components/ui/toast";
import { httpMessage, logError } from "@/lib/errors";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, Loader2, Paperclip, Plane, Ship, Truck, Package, X } from "lucide-react";
import { MODES, MODE_LABEL, SHIPMENT_TYPES, SHIPMENT_TYPE_LABEL, type Mode, type Place, type ShipmentType } from "@/lib/domain";
import { cargoSchema, contactSchema, fieldErrors, placeSchema } from "@/lib/validation";
import { z } from "zod";
import { LocationFields, fetchCountries } from "./LocationFields";
import { Field } from "./Field";
import { RouteMap, type MapPoint } from "@/components/map/RouteMap";

const MODE_ICON: Record<Mode, typeof Plane> = { air: Plane, sea: Ship, road: Truck, express: Package };
const MODE_NOTE: Record<Mode, string> = {
  air: "Days, priced by chargeable weight",
  sea: "Weeks, best for volume",
  road: "Regional, door to door",
  express: "Documents and parcels",
};
const STEPS = ["Route", "Cargo", "Contact", "Review"] as const;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx";

type State = {
  mode: Mode | "";
  shipmentType: ShipmentType | "";
  origin: Place | null;
  destination: Place | null;
  cargo: { description: string; quantity: string; weightKg: string; lengthCm: string; widthCm: string; heightCm: string };
  instructions: string;
  pickupAddress: string;
  deliveryAddress: string;
  contact: { name: string; email: string; phone: string; company: string };
  website: string;
};

export function QuoteForm({ initialMode, contact }: { initialMode?: Mode; contact?: { name: string; email: string; phone?: string; company?: string } }) {
  const [step, setStep] = useState(0);
  const [s, setS] = useState<State>({
    mode: initialMode ?? "",
    shipmentType: "",
    origin: null,
    destination: null,
    cargo: { description: "", quantity: "1", weightKg: "", lengthCm: "", widthCm: "", heightCm: "" },
    instructions: "",
    pickupAddress: "",
    deliveryAddress: "",
    contact: { name: contact?.name ?? "", email: contact?.email ?? "", phone: contact?.phone ?? "", company: contact?.company ?? "" },
    website: "",
  });
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ reference: string; id: string; token: string | null } | null>(null);
  const [routeInfo, setRouteInfo] = useState<string | null>(null);
  const [callingCode, setCallingCode] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  // Manual cities get a best-effort position from the geocoder so they still appear on the map.
  useEffect(() => {
    (["origin", "destination"] as const).forEach((k) => {
      const p = s[k];
      if (!p?.manual || p.lat != null || !p.city) return;
      fetch(`/api/geo/search?q=${encodeURIComponent(`${p.city}, ${p.countryName}`)}&country=${p.countryCode}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((res: { lat: number; lng: number }[]) => {
          if (Array.isArray(res) && res[0]) setS((cur) => (cur[k]?.city === p.city ? { ...cur, [k]: { ...cur[k]!, lat: res[0].lat, lng: res[0].lng } } : cur));
        })
        .catch(() => {});
    });
  }, [s.origin?.city, s.destination?.city]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!s.origin?.countryCode) return;
    fetchCountries().then((all) => setCallingCode(all.find((c) => c.code === s.origin!.countryCode)?.phone ?? null));
  }, [s.origin?.countryCode]);

  const points = useMemo<MapPoint[]>(() => {
    const out: MapPoint[] = [];
    if (s.origin?.lat != null && s.origin.lng != null) out.push({ lat: s.origin.lat, lng: s.origin.lng, label: s.origin.city, kind: "origin" });
    if (s.destination?.lat != null && s.destination.lng != null) out.push({ lat: s.destination.lat, lng: s.destination.lng, label: s.destination.city, kind: "destination" });
    return out;
  }, [s.origin, s.destination]);

  function validate(i: number): Record<string, string> {
    const e: Record<string, string> = {};
    const add = (r: z.ZodSafeParseResult<unknown>, prefix: string) => {
      if (!r.success) for (const [k, v] of Object.entries(fieldErrors(r.error))) e[prefix + k] ??= v;
    };
    if (i === 0) {
      if (!s.mode) e.mode = "Choose a shipping method";
      if (!s.shipmentType) e.shipmentType = "Choose a shipment type";
      add(placeSchema.safeParse(s.origin ?? {}), "origin.");
      add(placeSchema.safeParse(s.destination ?? {}), "destination.");
      if (s.origin && s.destination && s.origin.countryCode === s.destination.countryCode && s.origin.city.toLowerCase() === s.destination.city.toLowerCase())
        e["destination.city"] = "Destination is the same as the origin";
    }
    if (i === 1) {
      add(cargoSchema.safeParse(s.cargo), "cargo.");
      const dims = [s.cargo.lengthCm, s.cargo.widthCm, s.cargo.heightCm].filter(Boolean).length;
      if (dims > 0 && dims < 3) e["cargo.dims"] = "Enter all three dimensions, or leave them all empty";
    }
    if (i === 2) {
      add(contactSchema.safeParse(s.contact), "contact.");
      if (!s.pickupAddress.trim()) e.pickupAddress = "Enter the pickup address";
      if (!s.deliveryAddress.trim()) e.deliveryAddress = "Enter the delivery address";
    }
    return e;
  }

  function go(next: number) {
    if (next > step) {
      const e = validate(step);
      setErrors(e);
      if (Object.keys(e).length) {
        requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
        return;
      }
    } else setErrors({});
    setStep(next);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submit() {
    for (let i = 0; i < 3; i++) {
      const e = validate(i);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(i);
        return;
      }
    }
    setSubmitting(true);
    const payload = {
      ...s,
      cargo: { ...s.cargo, lengthCm: s.cargo.lengthCm || null, widthCm: s.cargo.widthCm || null, heightCm: s.cargo.heightCm || null },
      contact: { ...s.contact, company: s.contact.company || undefined },
    };
    const fd = new FormData();
    fd.set("payload", JSON.stringify(payload));
    files.forEach((f) => fd.append("documents", f));
    try {
      const r = await fetch("/api/quotes", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        reportFailure(r.status, j, "request");
        if (j.fields) setErrors(j.fields);
        return;
      }
      setDone({ reference: j.reference, id: j.id, token: j.token });
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      const m = logError("quote.submit", err);
      toast.error(m.title === "Something went wrong" ? "Request not sent" : m.title, { description: "Nothing was submitted. Try again." });
    } finally {
      setSubmitting(false);
    }
  }

  const set = <K extends keyof State>(k: K, v: State[K]) => setS((cur) => ({ ...cur, [k]: v }));
  const setCargo = (k: keyof State["cargo"], v: string) => setS((cur) => ({ ...cur, cargo: { ...cur.cargo, [k]: v } }));
  const setContact = (k: keyof State["contact"], v: string) => setS((cur) => ({ ...cur, contact: { ...cur.contact, [k]: v } }));

  if (done) {
    return (
      <div ref={top} className="card mx-auto max-w-2xl p-8 text-center sm:p-12" role="status">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-ok-soft text-ok">
          <Check className="size-7" aria-hidden />
        </span>
        <h2 className="t-h2 mt-6">Request received</h2>
        <p className="t-lead mx-auto mt-3 max-w-md">
          Your reference is <span className="t-mono font-semibold text-ink">{done.reference}</span>. We sent a confirmation to {s.contact.email}, and a priced quotation will follow there.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={`/quote/view/${done.id}?t=${done.token}`} className="btn btn-primary">
            View your request <ArrowRight aria-hidden className="arrow size-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div ref={top} className="scroll-mt-28">
      {/* Progress */}
      <ol className="mb-10 grid grid-cols-4 gap-2" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined}>
            <button
              type="button"
              disabled={i > step}
              onClick={() => i < step && go(i)}
              className="group flex w-full min-h-11 flex-col items-start gap-2 text-left disabled:cursor-default"
            >
              <span className={`h-1 w-full rounded-full transition-colors duration-300 ${i <= step ? "bg-ink" : "bg-line"}`} />
              <span className={`text-sm font-medium ${i === step ? "text-ink" : "text-muted"}`}>
                <span className="t-num mr-1.5 text-muted">{i + 1}</span>
                <span className="hidden sm:inline">{label}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 3) go(step + 1);
          else submit();
        }}
        noValidate
      >
        {/* honeypot */}
        <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
          <label>
            Website <input tabIndex={-1} autoComplete="off" value={s.website} onChange={(e) => set("website", e.target.value)} />
          </label>
        </div>

        {step === 0 && (
          <div className="grid gap-10 lg:grid-cols-[1fr_1fr]">
            <div className="space-y-8">
              <fieldset>
                <legend className="t-eyebrow mb-3">Shipping method</legend>
                <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-describedby={errors.mode ? "mode-err" : undefined}>
                  {MODES.map((m) => {
                    const Icon = MODE_ICON[m];
                    const on = s.mode === m;
                    return (
                      <label
                        key={m}
                        className={`relative flex min-h-[88px] cursor-pointer flex-col justify-between rounded-2xl p-4 transition-[box-shadow,background-color,transform] duration-200 active:scale-[0.98] ${
                          on ? "bg-ink text-white shadow-[0_10px_24px_-12px_rgb(14_23_38/0.6)]" : "bg-surface shadow-[0_0_0_1px_var(--color-line)] hover:shadow-[0_0_0_1px_#c9c1b1]"
                        }`}
                      >
                        <input type="radio" name="mode" value={m} checked={on} onChange={() => set("mode", m)} className="sr-only" />
                        <Icon aria-hidden className={`size-5 ${on ? "text-white" : "text-ink"}`} />
                        <span>
                          <span className="block font-semibold tracking-[-0.01em]">{MODE_LABEL[m]}</span>
                          <span className={`block text-xs ${on ? "text-white/70" : "text-muted"}`}>{MODE_NOTE[m]}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {errors.mode && <p id="mode-err" className="err">{errors.mode}</p>}
              </fieldset>

              <Field label="Shipment type" required error={errors.shipmentType}>
                {(p) => (
                  <select {...p} className="input" value={s.shipmentType} onChange={(e) => set("shipmentType", e.target.value as ShipmentType)}>
                    <option value="">Choose…</option>
                    {SHIPMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {SHIPMENT_TYPE_LABEL[t]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>

              <LocationFields legend="From" value={s.origin} onChange={(p) => set("origin", p)} errors={{ country: errors["origin.countryCode"] ?? errors["origin.countryName"], city: errors["origin.city"] }} />
              <LocationFields legend="To" value={s.destination} onChange={(p) => set("destination", p)} errors={{ country: errors["destination.countryCode"] ?? errors["destination.countryName"], city: errors["destination.city"] }} />
            </div>
            <div className="lg:sticky lg:top-28 lg:self-start">
              <RouteMap
                points={points}
                mode={s.mode || null}
                className="h-[320px] lg:h-[560px]"
                onRouteInfo={(i) =>
                  setRouteInfo(
                    !i ? null : i.kind === "road" ? `Road route: about ${i.km.toLocaleString()} km (${i.source}).` : i.kind === "straight" ? `Straight-line distance ${i.km.toLocaleString()} km. The line shows direction only, not the carrier's routing.` : i.reason,
                  )
                }
              />
              <p className="t-small mt-3 min-h-5" aria-live="polite">
                {points.length < 2 ? "Choose both cities to see them on the map." : routeInfo}
              </p>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="grid max-w-3xl gap-6">
            <Field label="What are you shipping?" required error={errors["cargo.description"]} hint="For example: 12 cartons of cosmetics, a spare engine, household goods.">
              {(p) => <textarea {...p} className="input" rows={3} value={s.cargo.description} onChange={(e) => setCargo("description", e.target.value)} />}
            </Field>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Number of packages" required error={errors["cargo.quantity"]}>
                {(p) => <input {...p} className="input t-num" inputMode="numeric" value={s.cargo.quantity} onChange={(e) => setCargo("quantity", e.target.value)} />}
              </Field>
              <Field label="Total weight (kg)" required error={errors["cargo.weightKg"]}>
                {(p) => <input {...p} className="input t-num" inputMode="decimal" value={s.cargo.weightKg} onChange={(e) => setCargo("weightKg", e.target.value)} />}
              </Field>
            </div>
            <fieldset>
              <legend className="label">Dimensions of one package (cm)</legend>
              <div className="grid grid-cols-3 gap-3">
                {(["lengthCm", "widthCm", "heightCm"] as const).map((k) => (
                  <div key={k}>
                    <label className="sr-only" htmlFor={k}>
                      {k.replace("Cm", "")} in centimetres
                    </label>
                    <input
                      id={k}
                      className="input t-num"
                      inputMode="decimal"
                      placeholder={k === "lengthCm" ? "Length" : k === "widthCm" ? "Width" : "Height"}
                      value={s.cargo[k]}
                      aria-invalid={!!errors["cargo." + k] || !!errors["cargo.dims"]}
                      onChange={(e) => setCargo(k, e.target.value)}
                    />
                  </div>
                ))}
              </div>
              {errors["cargo.dims"] ? <p className="err">{errors["cargo.dims"]}</p> : <p className="hint">Optional, but needed to work out volumetric weight for air and express.</p>}
            </fieldset>

            <div>
              <span className="label">Supporting documents</span>
              <label
                className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#cfc7b7] bg-surface px-4 py-6 text-center transition-colors hover:bg-[#fbfaf7]"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  setFiles((f) => [...f, ...Array.from(e.dataTransfer.files)].slice(0, 5));
                }}
              >
                <Paperclip aria-hidden className="size-5 text-muted" />
                <span className="text-sm font-medium">Drop files or click to attach</span>
                <span className="text-xs text-muted">Invoice, packing list, photos. PDF, images, Word or Excel, up to 10 MB each, 5 files.</span>
                <input
                  type="file"
                  multiple
                  accept={ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    setFiles((f) => [...f, ...Array.from(e.target.files ?? [])].slice(0, 5));
                    e.target.value = "";
                  }}
                />
              </label>
              {errors.documents && <p className="err">{errors.documents}</p>}
              {files.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {files.map((f, i) => (
                    <li key={f.name + i} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2 text-sm shadow-[0_0_0_1px_var(--color-line)]">
                      <FileText aria-hidden className="size-4 text-muted" />
                      <span className="min-w-0 flex-1 truncate">{f.name}</span>
                      <span className={`t-num text-xs ${f.size > 10 * 1024 * 1024 ? "text-danger" : "text-muted"}`}>{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                      <button type="button" className="grid size-9 place-items-center rounded-full hover:bg-surface-2" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}>
                        <X className="size-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Field label="Anything else we should know?" hint="Dates, handling needs, dangerous goods, incoterms.">
              {(p) => <textarea {...p} className="input" rows={3} value={s.instructions} onChange={(e) => set("instructions", e.target.value)} />}
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="grid max-w-3xl gap-6">
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label={`Pickup address in ${s.origin?.city ?? "origin city"}`} required error={errors.pickupAddress}>
                {(p) => <textarea {...p} className="input !min-h-24" rows={2} autoComplete="street-address" value={s.pickupAddress} onChange={(e) => set("pickupAddress", e.target.value)} />}
              </Field>
              <Field label={`Delivery address in ${s.destination?.city ?? "destination city"}`} required error={errors.deliveryAddress}>
                {(p) => <textarea {...p} className="input !min-h-24" rows={2} value={s.deliveryAddress} onChange={(e) => set("deliveryAddress", e.target.value)} />}
              </Field>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Full name" required error={errors["contact.name"]}>
                {(p) => <input {...p} className="input" autoComplete="name" value={s.contact.name} onChange={(e) => setContact("name", e.target.value)} />}
              </Field>
              <Field label="Company" hint="Optional">
                {(p) => <input {...p} className="input" autoComplete="organization" value={s.contact.company} onChange={(e) => setContact("company", e.target.value)} />}
              </Field>
              <Field label="Email" required error={errors["contact.email"]}>
                {(p) => <input {...p} type="email" className="input" autoComplete="email" value={s.contact.email} onChange={(e) => setContact("email", e.target.value)} />}
              </Field>
              <Field label="Phone" required error={errors["contact.phone"]} hint={callingCode ? `Include the country code, e.g. +${callingCode} for ${s.origin?.countryName}.` : "Include the country code."}>
                {(p) => (
                  <input
                    {...p}
                    type="tel"
                    className="input t-num"
                    autoComplete="tel"
                    placeholder={callingCode ? `+${callingCode}` : "+"}
                    value={s.contact.phone}
                    onFocus={() => !s.contact.phone && callingCode && setContact("phone", `+${callingCode} `)}
                    onChange={(e) => setContact("phone", e.target.value)}
                  />
                )}
              </Field>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
            <dl className="card divide-y divide-line">
              {[
                ["Method", s.mode ? MODE_LABEL[s.mode] : ""],
                ["Type", s.shipmentType ? SHIPMENT_TYPE_LABEL[s.shipmentType] : ""],
                ["From", `${s.origin?.city}, ${s.origin?.countryName}${s.origin?.manual ? " (typed)" : ""}`],
                ["To", `${s.destination?.city}, ${s.destination?.countryName}${s.destination?.manual ? " (typed)" : ""}`],
                ["Pickup", s.pickupAddress],
                ["Delivery", s.deliveryAddress],
                ["Cargo", `${s.cargo.quantity} × ${s.cargo.description}`],
                ["Weight", `${s.cargo.weightKg} kg`],
                ["Dimensions", s.cargo.lengthCm ? `${s.cargo.lengthCm} × ${s.cargo.widthCm} × ${s.cargo.heightCm} cm` : "Not given"],
                ["Documents", files.length ? files.map((f) => f.name).join(", ") : "None"],
                ["Contact", `${s.contact.name} · ${s.contact.email} · ${s.contact.phone}`],
                ...(s.instructions ? [["Notes", s.instructions]] : []),
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[110px_1fr] gap-4 px-6 py-3.5 text-[0.95rem]">
                  <dt className="text-muted">{k}</dt>
                  <dd className="break-words font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <div>
              <RouteMap points={points} mode={s.mode || null} className="h-[300px]" interactive={false} />
              <p className="t-small mt-4">
                We price your request from our current rate cards and send the quotation by email. Nothing is booked until you accept it.
              </p>
            </div>
          </div>
        )}

        <div className="mt-10 flex items-center justify-between gap-3 border-t border-line pt-6">
          {step > 0 ? (
            <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}>
              <ArrowLeft aria-hidden className="size-4" /> Back
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 aria-hidden className="size-4 animate-spin" /> Sending…
              </>
            ) : step < 3 ? (
              <>
                Continue <ArrowRight aria-hidden className="arrow size-4" />
              </>
            ) : (
              <>Send quote request</>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Reports a failed submission as one toast: field problems as a warning, everything else as an error. */
function reportFailure(status: number, j: { error?: string; fields?: Record<string, string> }, what: string) {
  if (j.fields && Object.keys(j.fields).length) return toast.warning(j.error ?? "Check the highlighted fields");
  const m = j.error ? { title: j.error, description: undefined } : httpMessage(status);
  toast.error(m.title, { description: m.description ?? `Your ${what} wasn't sent.` });
}
