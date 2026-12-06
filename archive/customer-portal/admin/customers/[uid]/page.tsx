import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/AppShell";
import { QuoteChip, ShipmentChip } from "@/components/ui/Status";
import { ButtonAction } from "@/components/admin/SmallForms";
import { requireStaffPage, hasPerm } from "@/lib/server/auth";
import { getProfile } from "@/lib/server/notify";
import { myQuotes, myShipments } from "@/lib/server/portal";
import { ROLE_LABEL } from "@/lib/rbac";
import { fmtDate, fmtDateTime } from "@/lib/site";
import { setUserStatusAction } from "../../actions";

export default async function Customer({ params }: { params: Promise<{ uid: string }> }) {
  const s = await requireStaffPage("customers.view");
  const { uid } = await params;
  const u = await getProfile(uid);
  if (!u) notFound();
  const [quotes, shipments] = await Promise.all([myQuotes(uid), myShipments(uid)]);
  return (
    <>
      <Link href="/admin/customers" className="link-u text-sm text-muted">← Customers</Link>
      <div className="mt-3"><PageTitle title={u.name} lead={`${u.email} · ${ROLE_LABEL[u.role]}`} actions={<span className={`chip ${u.status === "active" ? "chip-ok" : "chip-danger"}`}>{u.status === "active" ? "Active" : "Suspended"}</span>} /></div>
      <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
        <section className="card h-fit p-6">
          <dl className="space-y-3 text-sm">
            {[["Phone", u.phone ?? "—"], ["Company", u.company ?? "—"], ["Joined", fmtDate(u.createdAt)], ["Last sign-in", fmtDateTime(u.lastLoginAt)], ["Email confirmed", u.emailVerified ? "Yes" : "No"], ["Shipment emails", u.notify?.shipmentUpdates === false ? "Off" : "On"]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
          {hasPerm(s, "customers.manage") && uid !== s.uid && (
            <div className="mt-6 border-t border-line pt-5">
              {u.status === "active" ? (
                <ButtonAction action={setUserStatusAction} fields={{ uid, status: "suspended" }} label="Suspend account" className="btn btn-ghost btn-sm text-danger" confirm="Suspend this account? They are signed out everywhere and can't sign in until reactivated." success="Account suspended." />
              ) : (
                <ButtonAction action={setUserStatusAction} fields={{ uid, status: "active" }} label="Reactivate account" success="Account reactivated." />
              )}
            </div>
          )}
        </section>
        <div className="space-y-6">
          <section className="card overflow-x-auto">
            <h2 className="px-5 pt-5 font-semibold">Shipments ({shipments.length})</h2>
            <table className="table mt-2 min-w-[560px]">
              <tbody>
                {shipments.map((x) => <tr key={x.id}><td><Link className="t-mono link-u" href={`/admin/shipments/${x.id}`}>{x.trackingNumber}</Link></td><td>{x.origin.city} → {x.destination.city}</td><td>{fmtDate(x.createdAt)}</td><td><ShipmentChip status={x.status} /></td></tr>)}
                {shipments.length === 0 && <tr><td className="t-small">None.</td></tr>}
              </tbody>
            </table>
          </section>
          <section className="card overflow-x-auto">
            <h2 className="px-5 pt-5 font-semibold">Quotations ({quotes.length})</h2>
            <table className="table mt-2 min-w-[560px]">
              <tbody>
                {quotes.map((x) => <tr key={x.id}><td><Link className="t-mono link-u" href={`/admin/quotes/${x.id}`}>{x.reference}</Link></td><td>{x.origin.city} → {x.destination.city}</td><td>{fmtDate(x.createdAt)}</td><td><QuoteChip status={x.status} /></td></tr>)}
                {quotes.length === 0 && <tr><td className="t-small">None.</td></tr>}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </>
  );
}
