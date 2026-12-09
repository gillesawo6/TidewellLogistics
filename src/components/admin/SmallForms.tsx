"use client";

import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import type { FormState } from "@/lib/form-state";

type Act = (s: FormState, fd: FormData) => Promise<FormState>;

/** One-button server action with hidden fields and inline result. */
export function ButtonAction({ action, fields, label, pending = "Working…", className = "btn btn-secondary btn-sm", success = "Done", confirm }: { action: Act; fields: Record<string, string>; label: string; pending?: string; className?: string; success?: string; confirm?: string }) {
  return (
    <ActionForm action={action} className="space-y-2" success={success}>
      {() => (
        <>
          {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {confirm ? (
            <button className={className} onClick={(e) => { if (!window.confirm(confirm)) e.preventDefault(); }}>{label}</button>
          ) : (
            <SubmitButton className={className} pendingText={pending}>{label}</SubmitButton>
          )}
        </>
      )}
    </ActionForm>
  );
}

export function NoteForm({ action, id, kind }: { action: Act; id: string; kind: "shipments" | "quotes" | "messages" }) {
  return (
    <ActionForm action={action} success="Note added" resetOnSuccess className="space-y-3">
      {(st) => (
        <>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="kind" value={kind} />
          <label className="sr-only" htmlFor="note-body">Internal note</label>
          <textarea id="note-body" name="body" className="input" rows={2} placeholder="Internal note (not visible to the customer)" aria-invalid={!!st?.error} />
          <SubmitButton className="btn btn-secondary btn-sm" pendingText="Adding…">Add note</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function RecordAcceptance({ action, id }: { action: Act; id: string }) {
  return (
    <ActionForm action={action} success="Marked as accepted" className="space-y-2">
      {(st) => (
        <>
          <input type="hidden" name="id" value={id} />
          <label className="label" htmlFor="acc-note">Customer accepted by phone or email?</label>
          <input id="acc-note" name="note" className="input" placeholder="How and when, e.g. email of 12 May" aria-invalid={!!st?.error} />
          <SubmitButton className="btn btn-secondary btn-sm" pendingText="Saving…">Record acceptance</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
