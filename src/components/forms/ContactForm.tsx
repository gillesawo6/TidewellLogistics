"use client";

import { toast } from "@/components/ui/toast";
import { httpMessage, logError } from "@/lib/errors";
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { Field } from "./Field";
import { contactMessageSchema, fieldErrors } from "@/lib/validation";

const CATEGORIES = [
  ["quote", "Quotes and pricing"],
  ["tracking", "A shipment in progress"],
  ["customs", "Customs and documents"],
  ["account", "My account"],
  ["partnership", "Partnerships"],
  ["other", "Something else"],
] as const;

export function ContactForm({ defaults }: { defaults?: { name?: string; email?: string } }) {
  const [f, setF] = useState({ name: defaults?.name ?? "", email: defaults?.email ?? "", phone: "", category: "", message: "", website: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = contactMessageSchema.safeParse(f);
    if (!r.success) {
      setErrors(fieldErrors(r.error));
      return;
    }
    setErrors({});
    setState("busy");
    try {
      const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        reportFailure(res.status, j, "message");
        if (j.fields) setErrors(j.fields);
        setState("idle");
        return;
      }
      setState("sent");
    } catch (err) {
      const m = logError("contact.submit", err);
      toast.error(m.title === "Something went wrong" ? "Message not sent" : m.title, { description: "Nothing was sent. Try again." });
      setState("idle");
    }
  }

  if (state === "sent")
    return (
      <div role="status" className="card p-8">
        <span className="grid size-12 place-items-center rounded-full bg-ok-soft text-ok"><Check className="size-6" aria-hidden /></span>
        <h2 className="t-h3 mt-5">Message sent</h2>
        <p className="t-body mt-2">We emailed a copy to {f.email}. A member of the team will reply there, usually within one working day.</p>
      </div>
    );

  return (
    <form onSubmit={submit} className="card space-y-5 p-6 sm:p-8" noValidate>
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Website <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} /></label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" required error={errors.name}>{(p) => <input {...p} className="input" autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} />}</Field>
        <Field label="Email" required error={errors.email}>{(p) => <input {...p} type="email" className="input" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />}</Field>
        <Field label="Phone" hint="Optional, with country code">{(p) => <input {...p} type="tel" className="input" autoComplete="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} />}</Field>
        <Field label="Topic" required error={errors.category}>
          {(p) => (
            <select {...p} className="input" value={f.category} onChange={(e) => set("category", e.target.value)}>
              <option value="">Choose…</option>
              {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          )}
        </Field>
      </div>
      <Field label="Message" required error={errors.message}>{(p) => <textarea {...p} className="input" rows={5} value={f.message} onChange={(e) => set("message", e.target.value)} />}</Field>
      <button className="btn btn-primary btn-lg" disabled={state === "busy"}>
        {state === "busy" && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {state === "busy" ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}

/** Reports a failed submission as one toast: field problems as a warning, everything else as an error. */
function reportFailure(status: number, j: { error?: string; fields?: Record<string, string> }, what: string) {
  if (j.fields && Object.keys(j.fields).length) return toast.warning(j.error ?? "Check the highlighted fields");
  const m = j.error ? { title: j.error, description: undefined } : httpMessage(status);
  toast.error(m.title, { description: m.description ?? `Your ${what} wasn't sent.` });
}
