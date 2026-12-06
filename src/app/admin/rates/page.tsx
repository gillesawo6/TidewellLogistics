import { PageTitle } from "@/components/app/AppShell";
import { RateCardForm } from "@/components/admin/RateCardForm";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { MODES, MODE_LABEL, type RateCard } from "@/lib/domain";
import { fmtDateTime } from "@/lib/site";

export const metadata = { title: "Rate cards" };

const DIVISOR = { air: 6000, express: 5000, sea: 1000, road: 3000 } as const;

export default async function Rates() {
  await requireStaffPage("rates.manage");
  const snap = await adminDb().collection("rateCards").get();
  const cards = new Map(snap.docs.map((d) => [d.id, d.data() as RateCard]));
  return (
    <>
      <PageTitle title="Rate cards" lead="The business rules behind 'Fill from rate card' on quotations. Nothing is priced automatically until a card is active; staff always review before sending." />
      <div className="grid gap-6 lg:grid-cols-2">
        {MODES.map((m) => {
          const c = cards.get(m);
          return (
            <section key={m} className="card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-semibold">{MODE_LABEL[m]}</h2>
                <span className={`chip ${c?.active ? "chip-ok" : "chip-neutral"}`}>{c?.active ? "Active" : c ? "Inactive" : "Not set"}</span>
              </div>
              <RateCardForm mode={m} card={c ?? null} defaultDivisor={DIVISOR[m]} />
              {c?.updatedAt && <p className="t-small mt-3">Last changed {fmtDateTime(c.updatedAt)} by {c.updatedBy}</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
