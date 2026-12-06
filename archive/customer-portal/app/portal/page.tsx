import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageTitle, Stat, Empty } from "@/components/app/AppShell";
import { ShipmentChip, QuoteChip } from "@/components/ui/Status";
import { requireUser } from "@/lib/server/auth";
import { claimGuestRecords, myNotifications, myQuotes, myShipments } from "@/lib/server/portal";
import { MODE_LABEL } from "@/lib/domain";
import { fmtDate, fmtDateTime, fmtMoney } from "@/lib/site";

export default async function PortalHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const s = await requireUser();
  await claimGuestRecords(s).catch(() => 0);
  const [quotes, shipments, notes] = await Promise.all([myQuotes(s.uid), myShipments(s.uid), myNotifications(s.uid, 6)]);
  const active = shipments.filter((x) => x.status !== "delivered");
  const pending = quotes.filter((q) => ["submitted", "in_review", "quoted", "accepted"].includes(q.status));
  const awaiting = quotes.filter((q) => q.status === "quoted");
  return (
    <>
      {denied && <p role="alert" className="mb-6 rounded-2xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">That area needs a staff role. You&rsquo;re in your customer portal.</p>}
      <PageTitle
        title={`Hello, ${s.profile.name.split(" ")[0]}`}
        lead="Your shipments, quotations and updates."
        actions={
          <>
            <Link href="/quote" className="btn btn-accent">Request a quote</Link>
            <Link href="/track" className="btn btn-secondary">Track a number</Link>
          </>
        }
      />
      {awaiting.length > 0 && (
        <Link href={`/portal/quotes/${awaiting[0].id}`} className="card card-link mb-6 flex items-center justify-between gap-4 bg-accent-soft p-5 !shadow-none">
          <span>
            <span className="block font-semibold">{awaiting.length === 1 ? "A quotation is waiting for your answer" : `${awaiting.length} quotations are waiting for your answer`}</span>
            <span className="t-small">{awaiting[0].reference} · {awaiting[0].quotation ? fmtMoney(awaiting[0].quotation.total, awaiting[0].quotation.currency) : ""}</span>
          </span>
          <ArrowRight className="size-5" aria-hidden />
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active shipments" value={active.length} href="/portal/shipments" />
        <Stat label="Delivered" value={shipments.length - active.length} href="/portal/shipments" />
        <Stat label="Open quotations" value={pending.length} href="/portal/quotes" />
        <Stat label="All quote requests" value={quotes.length} href="/portal/quotes" />
      </div>

      <div className="mt-10 grid gap-8 xl:grid-cols-[1.5fr_1fr]">
        <section aria-labelledby="active-h">
          <h2 id="active-h" className="mb-4 text-lg font-semibold tracking-[-0.02em]">Active shipments</h2>
          {active.length === 0 ? (
            <Empty title="Nothing on the move" body="Accepted quotations become shipments here, with their tracking numbers." action={<Link className="btn btn-secondary btn-sm" href="/quote">Request a quote</Link>} />
          ) : (
            <ul className="space-y-3">
              {active.slice(0, 6).map((x) => (
                <li key={x.id}>
                  <Link href={`/portal/shipments/${x.id}`} className="card card-link flex flex-wrap items-center justify-between gap-3 p-5">
                    <span>
                      <span className="block font-semibold tracking-[-0.01em]">{x.origin.city} → {x.destination.city}</span>
                      <span className="t-small t-mono">{x.trackingNumber} · {MODE_LABEL[x.mode]}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      {x.estimatedDelivery && <span className="t-small">ETA {fmtDate(x.estimatedDelivery)}</span>}
                      <ShipmentChip status={x.status} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mb-4 mt-10 text-lg font-semibold tracking-[-0.02em]">Recent quotations</h2>
          {quotes.length === 0 ? (
            <Empty title="No quote requests yet" action={<Link className="btn btn-secondary btn-sm" href="/quote">Request your first quote</Link>} />
          ) : (
            <ul className="card divide-y divide-line">
              {quotes.slice(0, 5).map((q) => (
                <li key={q.id}>
                  <Link href={`/portal/quotes/${q.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-[#faf8f4]">
                    <span>
                      <span className="block font-medium">{q.origin.city} → {q.destination.city}</span>
                      <span className="t-small t-mono">{q.reference}</span>
                    </span>
                    <QuoteChip status={q.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-8">
          <section aria-labelledby="notes-h">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="notes-h" className="text-lg font-semibold tracking-[-0.02em]">Recent updates</h2>
              <Link href="/portal/notifications" className="link-u text-sm font-medium">All</Link>
            </div>
            {notes.length === 0 ? (
              <p className="t-small">Updates on your quotations and shipments appear here.</p>
            ) : (
              <ul className="card divide-y divide-line">
                {notes.map((n) => (
                  <li key={n.id} className="px-5 py-4">
                    <Link href={n.href ?? "/portal/notifications"} className="block">
                      <span className="flex items-center gap-2 font-medium">{!n.read && <span className="size-2 rounded-full bg-accent" aria-label="Unread" />}{n.title}</span>
                      <span className="t-small block">{n.body}</span>
                      <span className="mt-1 block text-xs text-muted">{fmtDateTime(n.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card p-5" aria-labelledby="acct-h">
            <h2 id="acct-h" className="font-semibold">Account</h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">Email</dt><dd className="truncate">{s.email}</dd></div>
              {s.profile.company && <div className="flex justify-between gap-3"><dt className="text-muted">Company</dt><dd>{s.profile.company}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-muted">Member since</dt><dd>{fmtDate(s.profile.createdAt)}</dd></div>
            </dl>
            <Link href="/portal/settings" className="btn btn-secondary btn-sm mt-4">Manage account</Link>
          </section>
        </aside>
      </div>
    </>
  );
}
