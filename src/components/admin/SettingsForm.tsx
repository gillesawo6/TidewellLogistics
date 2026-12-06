"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { saveSettingsAction } from "@/app/admin/actions";
import { Repeater } from "./Repeater";
import type { SiteSettings } from "@/lib/domain";

export function SettingsForm({ initial }: { initial: SiteSettings }) {
  const [s, setS] = useState<SiteSettings>(initial);
  const [notify, setNotify] = useState(initial.notifyEmails.join(", "));
  const set = <K extends keyof SiteSettings>(k: K, v: SiteSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const { updatedAt: _u, ...rest } = s;
  const payload = JSON.stringify({ ...rest, notifyEmails: notify.split(/[,\s]+/).filter(Boolean) });

  const text = (k: "companyName" | "tagline" | "intro" | "mission" | "vision", label: string, area = false) => (
    <div>
      <label className="label" htmlFor={`s-${k}`}>{label}</label>
      {area ? <textarea id={`s-${k}`} className="input" rows={3} value={s[k]} onChange={(e) => set(k, e.target.value)} /> : <input id={`s-${k}`} className="input" value={s[k]} onChange={(e) => set(k, e.target.value)} />}
    </div>
  );

  return (
    <ActionForm action={saveSettingsAction} success="Website content saved and published." className="space-y-6">
      {(st) => (
        <>
          <input type="hidden" name="settings" value={payload} />
          {st?.fields && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{Object.entries(st.fields).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
          <section className="card space-y-5 p-6">
            <h2 className="font-semibold">Company</h2>
            {text("companyName", "Company name")}
            {text("tagline", "Tagline")}
            {text("intro", "Introduction (About page)", true)}
            <div className="grid gap-5 md:grid-cols-2">{text("mission", "Mission", true)}{text("vision", "Vision", true)}</div>
            <Repeater label="Values" items={s.values} onChange={(v) => set("values", v)} blank={{ title: "", body: "" }} max={8} fields={[{ key: "title", label: "Title" }, { key: "body", label: "Description", type: "textarea", wide: true }]} />
            <Repeater label="Verified figures (shown only when added)" items={s.stats} onChange={(v) => set("stats", v)} blank={{ label: "", value: "" }} max={6} fields={[{ key: "value", label: "Figure", placeholder: "e.g. 1,200" }, { key: "label", label: "Label", placeholder: "e.g. containers moved in 2025" }]} />
          </section>
          <section className="card space-y-5 p-6">
            <h2 className="font-semibold">Contact</h2>
            <Repeater label="Email addresses" items={s.emails} onChange={(v) => set("emails", v)} blank={{ label: "", address: "" }} max={6} fields={[{ key: "label", label: "Label" }, { key: "address", label: "Email", type: "email" }]} />
            <Repeater label="Phone numbers" items={s.phones} onChange={(v) => set("phones", v)} blank={{ label: "", number: "" }} max={6} fields={[{ key: "label", label: "Label" }, { key: "number", label: "Number with country code", placeholder: "+237 …" }]} />
            <Repeater label="Offices" items={s.offices} onChange={(v) => set("offices", v)} blank={{ name: "", street: "", city: "", country: "", lat: null, lng: null }} fields={[{ key: "name", label: "Name" }, { key: "street", label: "Street or district" }, { key: "city", label: "City" }, { key: "country", label: "Country" }, { key: "lat", label: "Latitude", type: "number" }, { key: "lng", label: "Longitude", type: "number" }]} />
            <Repeater label="Opening hours" items={s.hours} onChange={(v) => set("hours", v)} blank={{ days: "", time: "" }} max={8} fields={[{ key: "days", label: "Days" }, { key: "time", label: "Hours" }]} />
            <Repeater label="Social links" items={s.social} onChange={(v) => set("social", v)} blank={{ label: "", url: "" }} max={8} fields={[{ key: "label", label: "Network" }, { key: "url", label: "URL", type: "url" }]} />
            <div>
              <label className="label" htmlFor="s-notify">Send admin notifications to</label>
              <input id="s-notify" className="input" value={notify} onChange={(e) => setNotify(e.target.value)} placeholder="ops@yourcompany.com, quotes@yourcompany.com" />
              <p className="hint">New quote requests, decisions and contact messages. Falls back to the first email above.</p>
            </div>
          </section>
          <section className="card space-y-4 p-6">
            <h2 className="font-semibold">WhatsApp button</h2>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={s.whatsapp.enabled} onChange={(e) => set("whatsapp", { ...s.whatsapp, enabled: e.target.checked })} className="size-5 accent-[var(--color-ink)]" /> Show the floating “Chat with us” button</label>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="label" htmlFor="s-wa">WhatsApp Business number</label>
                <input id="s-wa" className="input t-num" placeholder="+237 6XX XXX XXX" value={s.whatsapp.number} onChange={(e) => set("whatsapp", { ...s.whatsapp, number: e.target.value })} />
                <p className="hint">International format with country code. The link becomes wa.me/&lt;digits&gt;.</p>
              </div>
              <div>
                <label className="label" htmlFor="s-wam">Prefilled message</label>
                <input id="s-wam" className="input" value={s.whatsapp.message} onChange={(e) => set("whatsapp", { ...s.whatsapp, message: e.target.value })} />
              </div>
            </div>
          </section>
          <section className="card space-y-4 p-6">
            <h2 className="font-semibold">Announcement bar</h2>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={s.announcement.enabled} onChange={(e) => set("announcement", { ...s.announcement, enabled: e.target.checked })} className="size-5 accent-[var(--color-ink)]" /> Show at the top of every public page</label>
            <div className="grid gap-4 md:grid-cols-2">
              <div><label className="label" htmlFor="s-an">Text</label><input id="s-an" className="input" value={s.announcement.text} onChange={(e) => set("announcement", { ...s.announcement, text: e.target.value })} /></div>
              <div><label className="label" htmlFor="s-anh">Link (optional)</label><input id="s-anh" className="input" placeholder="/services/sea-freight" value={s.announcement.href ?? ""} onChange={(e) => set("announcement", { ...s.announcement, href: e.target.value })} /></div>
            </div>
          </section>
          <div className="sticky bottom-4 z-10"><SubmitButton className="btn btn-accent btn-lg shadow-[var(--shadow-lift)]" pendingText="Publishing…">Save and publish</SubmitButton></div>
        </>
      )}
    </ActionForm>
  );
}
