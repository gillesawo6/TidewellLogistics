"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { updatePrefs, updateProfile } from "../actions";

type P = { name: string; phone: string; company: string; email: string; notify: { quoteUpdates: boolean; shipmentUpdates: boolean; marketing: boolean } };

export function ProfileForms({ profile }: { profile: P }) {
  const [reset, setReset] = useState<"idle" | "busy" | "sent" | "error">("idle");
  return (
    <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
      <section className="card p-6">
        <h2 className="text-lg font-semibold tracking-[-0.02em]">Profile</h2>
        <ActionForm action={updateProfile} className="mt-5 space-y-5">
          {(st) => (
            <>
              <div>
                <label className="label" htmlFor="name">Full name</label>
                <input id="name" name="name" className="input" defaultValue={profile.name} aria-invalid={!!st?.fields?.name} />
                {st?.fields?.name && <p className="err">{st.fields.name}</p>}
              </div>
              <div>
                <label className="label" htmlFor="phone">Phone</label>
                <input id="phone" name="phone" type="tel" className="input" defaultValue={profile.phone} aria-invalid={!!st?.fields?.phone} />
                {st?.fields?.phone ? <p className="err">{st.fields.phone}</p> : <p className="hint">With country code, e.g. +237…</p>}
              </div>
              <div>
                <label className="label" htmlFor="company">Company</label>
                <input id="company" name="company" className="input" defaultValue={profile.company} />
              </div>
              <div>
                <span className="label">Email</span>
                <p className="t-body">{profile.email}</p>
              </div>
              <SubmitButton>Save profile</SubmitButton>
            </>
          )}
        </ActionForm>
      </section>
      <div className="space-y-6">
        <section className="card p-6">
          <h2 className="text-lg font-semibold tracking-[-0.02em]">Email notifications</h2>
          <ActionForm action={updatePrefs} className="mt-5 space-y-4" success="Preferences saved.">
            {() => (
              <>
                {[
                  ["quoteUpdates", "Quotation updates", "When a quotation is ready or changes", profile.notify.quoteUpdates],
                  ["shipmentUpdates", "Shipment updates", "Each milestone: dispatch, customs, delivery", profile.notify.shipmentUpdates],
                  ["marketing", "News and offers", "Occasional service news", profile.notify.marketing],
                ].map(([k, l, d, v]) => (
                  <label key={k as string} className="flex min-h-11 cursor-pointer items-start gap-3">
                    <input type="checkbox" name={k as string} defaultChecked={v as boolean} className="mt-1 size-5 accent-[var(--color-ink)]" />
                    <span>
                      <span className="block font-medium">{l as string}</span>
                      <span className="t-small">{d as string}</span>
                    </span>
                  </label>
                ))}
                <p className="t-small">Booking confirmations and password emails are always sent.</p>
                <SubmitButton>Save preferences</SubmitButton>
              </>
            )}
          </ActionForm>
        </section>
        <section className="card p-6">
          <h2 className="text-lg font-semibold tracking-[-0.02em]">Password</h2>
          <p className="t-body mt-2 text-[0.95rem]">We&rsquo;ll email a secure link to {profile.email} to set a new password.</p>
          <button
            className="btn btn-secondary mt-4"
            disabled={reset === "busy" || reset === "sent"}
            onClick={async () => {
              setReset("busy");
              const r = await fetch("/api/auth/password-reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: profile.email }) }).catch(() => null);
              setReset(r?.ok ? "sent" : "error");
            }}
          >
            {reset === "busy" ? "Sending…" : reset === "sent" ? "Link sent" : "Email me a reset link"}
          </button>
          {reset === "error" && <p className="err">Couldn&rsquo;t send. Try again in a few minutes.</p>}
        </section>
      </div>
    </div>
  );
}
