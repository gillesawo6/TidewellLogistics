"use client";

import Image from "next/image";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { saveServiceAction } from "@/app/admin/actions";
import { MODES, MODE_LABEL, type Service } from "@/lib/domain";

export function ServiceForm({ service, original, photos }: { service: Service; original: string; photos: string[] }) {
  const [s, setS] = useState(service);
  const [benefits, setBenefits] = useState(service.benefits.join("\n"));
  const [process, setProcess] = useState(service.process.join("\n"));
  const set = <K extends keyof Service>(k: K, v: Service[K]) => setS((x) => ({ ...x, [k]: v }));
  const lines = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);
  const payload = JSON.stringify({ ...s, benefits: lines(benefits), process: lines(process), updatedAt: undefined });
  return (
    <ActionForm action={saveServiceAction} success="Service saved and published." className="max-w-4xl space-y-6">
      {(st) => (
        <>
          <input type="hidden" name="service" value={payload} />
          <input type="hidden" name="original" value={original} />
          {st?.fields && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{Object.entries(st.fields).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
          <section className="card grid gap-5 p-6 md:grid-cols-2">
            <div><label className="label" htmlFor="sv-title">Title</label><input id="sv-title" className="input" value={s.title} onChange={(e) => set("title", e.target.value)} /></div>
            <div><label className="label" htmlFor="sv-slug">Web address</label><input id="sv-slug" className="input t-mono" value={s.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} /><p className="hint">/services/{s.slug || "…"}</p></div>
            <div className="md:col-span-2"><label className="label" htmlFor="sv-sum">Summary</label><input id="sv-sum" className="input" value={s.summary} onChange={(e) => set("summary", e.target.value)} /></div>
            <div className="md:col-span-2"><label className="label" htmlFor="sv-body">Description</label><textarea id="sv-body" className="input" rows={5} value={s.body} onChange={(e) => set("body", e.target.value)} /></div>
            <div><label className="label" htmlFor="sv-ben">Benefits (one per line)</label><textarea id="sv-ben" className="input" rows={5} value={benefits} onChange={(e) => setBenefits(e.target.value)} /></div>
            <div><label className="label" htmlFor="sv-proc">Process steps (one per line)</label><textarea id="sv-proc" className="input" rows={5} value={process} onChange={(e) => setProcess(e.target.value)} /></div>
            <div><label className="label" htmlFor="sv-mode">Quote form method</label><select id="sv-mode" className="input" value={s.mode ?? ""} onChange={(e) => set("mode", (e.target.value || null) as Service["mode"])}><option value="">None (general)</option>{MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}</select></div>
            <div><label className="label" htmlFor="sv-order">Order</label><input id="sv-order" className="input t-num" value={s.order} onChange={(e) => set("order", Number(e.target.value) || 0)} /></div>
          </section>
          <section className="card space-y-4 p-6">
            <fieldset>
              <legend className="label">Photograph</legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {photos.map((p) => (
                  <label key={p} className={`relative aspect-[4/3] cursor-pointer overflow-hidden rounded-xl ring-offset-2 ${s.image === p ? "ring-2 ring-ink" : ""}`}>
                    <input type="radio" name="img" className="sr-only" checked={s.image === p} onChange={() => set("image", p)} />
                    <Image src={p} alt={p.split("/").pop()!.replace(".jpg", "").replace(/-/g, " ")} fill sizes="160px" className="object-cover" />
                  </label>
                ))}
              </div>
            </fieldset>
            <div><label className="label" htmlFor="sv-alt">Describe the photograph (for screen readers)</label><input id="sv-alt" className="input" value={s.imageAlt} onChange={(e) => set("imageAlt", e.target.value)} /></div>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={s.published} onChange={(e) => set("published", e.target.checked)} className="size-5 accent-[var(--color-ink)]" /> Published</label>
          </section>
          <SubmitButton className="btn btn-accent btn-lg">Save service</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
