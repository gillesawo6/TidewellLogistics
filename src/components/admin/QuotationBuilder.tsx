"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { rateCardEstimate, sendQuotationAction } from "@/app/admin/actions";
import { fmtMoney } from "@/lib/site";
import type { Quotation } from "@/lib/domain";

/** Line-item quotation editor. "Fill from rate card" uses the stored business rules; staff can then adjust. */
export function QuotationBuilder({ id, existing, resend }: { id: string; existing?: Quotation; resend: boolean }) {
  const inTwoWeeks = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const [currency, setCurrency] = useState(existing?.currency ?? "XAF");
  const [lines, setLines] = useState(existing?.lines.map((l) => ({ label: l.label, amount: String(l.amount) })) ?? [{ label: "", amount: "" }]);
  const [validUntil, setValidUntil] = useState(existing?.validUntil ?? inTwoWeeks);
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [transitNote, setTransitNote] = useState(existing?.transitNote ?? "");
  const [rateMsg, setRateMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const total = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);

  const payload = JSON.stringify({ currency, lines: lines.map((l) => ({ label: l.label, amount: l.amount === "" ? NaN : Number(l.amount) })), validUntil, notes: notes || undefined, transitNote: transitNote || undefined });

  return (
    <ActionForm action={sendQuotationAction} success="Quotation sent to the customer." className="space-y-5">
      {(st) => (
        <>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="quotation" value={payload} />
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-32">
              <label className="label" htmlFor="cur">Currency</label>
              <input id="cur" className="input uppercase" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} aria-invalid={!!st?.fields?.currency} />
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await rateCardEstimate(id);
                  if ("error" in r) return setRateMsg(r.error ?? null);
                  setCurrency(r.currency);
                  setLines(r.lines.map((l) => ({ label: l.label, amount: String(l.amount) })));
                  setRateMsg(`Filled from the rate card: ${r.chargeableKg} kg chargeable${r.volumetricKg ? ` (volumetric ${r.volumetricKg} kg)` : ""}. Review before sending.`);
                })
              }
            >
              {pending ? "Calculating…" : "Fill from rate card"}
            </button>
          </div>
          {rateMsg && <p className="t-small rounded-xl bg-surface-2/70 px-3 py-2">{rateMsg}</p>}

          <fieldset>
            <legend className="label">Charges</legend>
            <ul className="space-y-2">
              {lines.map((l, i) => (
                <li key={i} className="grid grid-cols-[1fr_140px_44px] gap-2">
                  <label className="sr-only" htmlFor={`l-${i}`}>Charge {i + 1} label</label>
                  <input id={`l-${i}`} className="input" placeholder="e.g. Ocean freight, customs fee" value={l.label} aria-invalid={!!st?.fields?.[`lines.${i}.label`]} onChange={(e) => setLines((x) => x.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} />
                  <label className="sr-only" htmlFor={`a-${i}`}>Charge {i + 1} amount</label>
                  <input id={`a-${i}`} className="input t-num text-right" inputMode="decimal" placeholder="0" value={l.amount} aria-invalid={!!st?.fields?.[`lines.${i}.amount`]} onChange={(e) => setLines((x) => x.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)))} />
                  <button type="button" className="grid size-12 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-danger" aria-label={`Remove charge ${i + 1}`} onClick={() => setLines((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : x))}>
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setLines((x) => [...x, { label: "", amount: "" }])}>
              <Plus className="size-4" aria-hidden /> Add a charge
            </button>
            {st?.fields?.lines && <p className="err">{st.fields.lines}</p>}
          </fieldset>

          <p className="flex items-baseline justify-between border-t border-line pt-4">
            <span className="font-semibold">Total</span>
            <span className="t-num text-2xl font-semibold tracking-[-0.03em]">{fmtMoney(total, currency.length === 3 ? currency : "XAF")}</span>
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="valid">Valid until</label>
              <input id="valid" type="date" className="input" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="transit">Transit note</label>
              <input id="transit" className="input" placeholder="e.g. Sailing every Tuesday" value={transitNote} onChange={(e) => setTransitNote(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="notes">Notes to the customer</label>
            <textarea id="notes" className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <SubmitButton pendingText="Sending…" className="btn btn-accent">{resend ? "Send revised quotation" : "Send quotation"}</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
