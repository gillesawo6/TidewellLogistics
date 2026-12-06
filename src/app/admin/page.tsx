import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { PageTitle, Stat } from "@/components/app/AppShell";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { can } from "@/lib/rbac";
import { SHIPMENT_STATUSES, SHIPMENT_STATUS_LABEL, type Quote, type Shipment, type ShipmentStatus } from "@/lib/domain";
import { fmtDateTime, fmtMoney } from "@/lib/site";

export const metadata = { title: "Overview" };

export default async function AdminHome() {
  const s = await requireStaffPage();
  const db = adminDb();
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const twoDaysAgo = new Date(Date.now() - 2 * 864e5).toISOString();
  const [shipSnap, quoteSnap, failedEmails, audit, newMessages] = await Promise.all([
    db.collection("shipments").select("status", "createdAt", "reference", "trackingNumber", "exceptionNote", "origin", "destination").get(),
    db.collection("quotes").select("status", "createdAt", "quotation", "reference", "contact").get(),
    can(s.profile.role, "emails.view") ? db.collection("emails").where("status", "==", "failed").count().get().then((r) => r.data().count) : Promise.resolve(0),
    can(s.profile.role, "audit.view") ? db.collection("auditLogs").orderBy("at", "desc").limit(8).get() : Promise.resolve(null),
    can(s.profile.role, "messages.view") ? db.collection("messages").where("status", "==", "new").count().get().then((r) => r.data().count) : Promise.resolve(0),
  ]);
  const shipments = shipSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Shipment);
  const quotes = quoteSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Quote);
  const byStatus = Object.fromEntries(SHIPMENT_STATUSES.map((st) => [st, 0])) as Record<ShipmentStatus, number>;
  shipments.forEach((x) => byStatus[x.status]++);
  const delivered = byStatus.delivered;
  const active = shipments.length - delivered;
  const pending = quotes.filter((q) => ["submitted", "in_review", "quoted"].includes(q.status));
  const newQuotes = quotes.filter((q) => q.createdAt >= weekAgo);
  const stale = quotes.filter((q) => q.status === "submitted" && q.createdAt < twoDaysAgo);
  const exceptions = shipments.filter((x) => x.status === "exception");

  // Revenue = totals of quotations customers accepted or booked, per currency. Shown only to finance-capable roles.
  const revenue = new Map<string, number>();
  quotes.filter((q) => (q.status === "accepted" || q.status === "booked") && q.quotation).forEach((q) => revenue.set(q.quotation!.currency, (revenue.get(q.quotation!.currency) ?? 0) + q.quotation!.total));
  const max = Math.max(1, ...Object.values(byStatus));

  return (
    <>
      <PageTitle title="Operations overview" lead="Live figures from the database." actions={<><Link href="/admin/shipments/new" className="btn btn-primary">New shipment</Link><Link href="/admin/quotes?status=submitted" className="btn btn-secondary">New requests</Link></>} />

      {(exceptions.length > 0 || stale.length > 0 || failedEmails > 0 || newMessages > 0) && (
        <ul className="mb-8 space-y-2" aria-label="Alerts">
          {exceptions.length > 0 && <Alert href="/admin/shipments?status=exception">{exceptions.length} shipment{exceptions.length > 1 ? "s" : ""} flagged as exception or delayed</Alert>}
          {stale.length > 0 && <Alert href="/admin/quotes?status=submitted">{stale.length} quote request{stale.length > 1 ? "s" : ""} waiting more than 48 hours</Alert>}
          {failedEmails > 0 && <Alert href="/admin/emails?status=failed">{failedEmails} email{failedEmails > 1 ? "s" : ""} failed to send</Alert>}
          {newMessages > 0 && <Alert href="/admin/messages">{newMessages} unanswered contact message{newMessages > 1 ? "s" : ""}</Alert>}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="New messages" value={newMessages} href="/admin/messages" />
        <Stat label="Total shipments" value={shipments.length} href="/admin/shipments" />
        <Stat label="Active shipments" value={active} href="/admin/shipments?status=active" />
        <Stat label="Delivered" value={delivered} href="/admin/shipments?status=delivered" />
        <Stat label="Pending quotations" value={pending.length} href="/admin/quotes" />
        <Stat label="New requests (7 days)" value={newQuotes.length} href="/admin/quotes?status=submitted" />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <section className="card p-6" aria-labelledby="status-h">
          <h2 id="status-h" className="font-semibold">Shipments by status</h2>
          {shipments.length === 0 ? (
            <p className="t-small mt-4">No shipments yet.</p>
          ) : (
            <ul className="mt-5 space-y-3">
              {SHIPMENT_STATUSES.map((st) => (
                <li key={st} className="grid grid-cols-[150px_1fr_40px] items-center gap-3 text-sm">
                  <Link href={`/admin/shipments?status=${st}`} className="link-u truncate">{SHIPMENT_STATUS_LABEL[st]}</Link>
                  <span className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                    <span className={`block h-full rounded-full ${st === "exception" ? "bg-danger" : st === "delivered" ? "bg-ok" : "bg-ink"}`} style={{ width: `${(byStatus[st] / max) * 100}%` }} />
                  </span>
                  <span className="t-num text-right font-semibold">{byStatus[st]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          {can(s.profile.role, "finance.view") && (
            <section className="card p-6" aria-labelledby="rev-h">
              <h2 id="rev-h" className="font-semibold">Accepted quotation value</h2>
              <p className="t-small mt-1">Sum of quotations customers accepted or booked, by currency.</p>
              {revenue.size === 0 ? <p className="t-small mt-4">None accepted yet.</p> : (
                <ul className="mt-4 space-y-1">
                  {[...revenue].map(([c, v]) => <li key={c} className="t-num text-2xl font-semibold tracking-[-0.03em]">{fmtMoney(v, c)}</li>)}
                </ul>
              )}
            </section>
          )}
          {audit && (
            <section className="card p-6" aria-labelledby="act-h">
              <div className="flex items-center justify-between">
                <h2 id="act-h" className="font-semibold">Recent activity</h2>
                <Link href="/admin/audit" className="link-u text-sm">All</Link>
              </div>
              <ul className="mt-4 space-y-3 text-sm">
                {audit.docs.map((d) => (
                  <li key={d.id}>
                    <span className="font-medium">{d.get("action")}</span> <span className="text-muted">by {d.get("actorEmail") ?? "customer link / system"}</span>
                    <span className="block text-xs text-muted">{fmtDateTime(d.get("at"))}</span>
                  </li>
                ))}
                {audit.empty && <li className="t-small">Nothing recorded yet.</li>}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Alert({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 rounded-2xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn hover:brightness-[0.98]">
        <AlertTriangle className="size-4 shrink-0" aria-hidden /> {children}
      </Link>
    </li>
  );
}
