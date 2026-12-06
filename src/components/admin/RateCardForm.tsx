"use client";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { saveRateCardAction } from "@/app/admin/actions";
import type { RateCard } from "@/lib/domain";

export function RateCardForm({ mode, card, defaultDivisor }: { mode: string; card: RateCard | null; defaultDivisor: number }) {
  const f = (k: keyof RateCard, label: string, hint?: string) => (
    <div>
      <label className="label" htmlFor={`${mode}-${k}`}>{label}</label>
      <input id={`${mode}-${k}`} name={k} className="input t-num" inputMode="decimal" defaultValue={card ? String(card[k] ?? "") : k === "volumetricDivisor" ? defaultDivisor : ""} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
  return (
    <ActionForm action={saveRateCardAction} success="Rate card saved." className="space-y-4">
      {(st) => (
        <>
          <input type="hidden" name="mode" value={mode} />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor={`${mode}-currency`}>Currency</label>
              <input id={`${mode}-currency`} name="currency" maxLength={3} className="input uppercase" defaultValue={card?.currency ?? "GBP"} />
            </div>
            {f("perKg", "Rate per chargeable kg")}
            {f("minCharge", "Minimum freight charge")}
            {f("baseFee", "Booking / documentation fee")}
            {f("fuelSurchargePct", "Fuel surcharge %")}
            {f("handlingFee", "Handling fee")}
            {f("volumetricDivisor", "Volumetric divisor (cm³/kg)", "Air 6000, express 5000 are common")}
          </div>
          <div>
            <label className="label" htmlFor={`${mode}-notes`}>Notes</label>
            <input id={`${mode}-notes`} name="notes" className="input" defaultValue={card?.notes ?? ""} />
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="active" defaultChecked={card?.active ?? false} className="size-5 accent-[var(--color-ink)]" /> Active</label>
          {st?.fields && <p className="err">{Object.values(st.fields)[0]}</p>}
          <SubmitButton>Save rate card</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
