import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/AppShell";
import { QuoteChip, ShipmentChip } from "@/components/ui/Status";
import { requireStaffPage, hasPerm } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { toRow } from "@/lib/server/ops";
import { MESSAGE_STATUS_LABEL, type QuoteStatus, type Shipment } from "@/lib/domain";
import { fmtDate, fmtDateTime } from "@/lib/site";

export default async function CustomerPage({ params }: { params: Promise<{ email: string }> }) {
  const s = await requireStaffPage("shipments.view");
  const email = decodeURIComponent((await params).email).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email) || email.length > 254) notFound();
  const db = adminDb();
  const [ships, quotes, msgs] = await Promise.all([
    db.collection("shipments").where("customerEmail", "==", email).limit(200).get(),
    hasPerm(s, "quotes.view") ? db.collection("quotes").where("contact.email", "==", email).limit(200).get() : Promise.resolve(null),
    hasPerm(s, "messages.view") ? db.collection("messages").where("email", "==", email).limit(200).get() : Promise.resolve(null),
  ]);
  if (ships.empty && !quotes?.size && !msgs?.size) notFound();

  const rows = ships.docs.map((d) => toRow(d.id, d.data() as Partial<Shipment>)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const qs = (quotes?.docs ?? []).map((d) => ({ id: d.id, reference: d.get("reference") as string, status: d.get("status") as QuoteStatus, createdAt: d.get("createdAt") as string, contact: d.get("contact"), origin: d.get("origin"), destination: d.get("destination") })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ms = (msgs?.docs ?? []).map((d) => ({ id: d.id, category: d.get("category") as string, status: d.get("status") as string, createdAt: d.get("createdAt") as string, name: d.get("name") as string, phone: d.get("phone") as string | undefined })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const name = rows[0]?.customerName || qs[0]?.contact?.name || ms[0]?.name || email;
  const company = qs.find((q) => q.contact?.company)?.contact.company;
  const phones = [...new Set([...ships.docs.map((d) => d.get("customerPhone")), ...qs.map((q) => q.contact?.phone), ...ms.map((m) => m.phone)].filter(Boolean))] as string[];
  type Ev = { at: string; text: string; href: string };
  const history: Ev[] = [
    ...rows.map((r) => ({ at: r.createdAt, text: `Shipment ${r.trackingNumber} booked (${r.origin.city} → ${r.destination.city})`, href: `/admin/shipments/${r.id}` })),
    ...rows.filter((r) => r.deliveredAt).map((r) => ({ at: r.deliveredAt!, text: `Shipment ${r.trackingNumber} delivered`, href: `/admin/shipments/${r.id}` })),
    ...qs.map((q) => ({ at: q.createdAt, text: `Quote request ${q.reference}`, href: `/admin/quotes/${q.id}` })),
    ...ms.map((m) => ({ at: m.createdAt, text: `Enquiry: ${m.category}`, href: `/admin/messages/${m.id}` })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <Link href="/admin/customers" className="link-u text-sm text-muted">← Customers</Link>
      <div className="mt-3">
        <PageTitle title={name} lead={[company, email, ...phones].filter(Boolean).join(" · ")} actions={hasPerm(s, "shipments.create") ? <Link href="/admin/shipments/new" className="btn btn-secondary">New shipment</Link> : null} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="card overflow-x-auto" aria-labelledby="cs-h">
            <h2 id="cs-h" className="px-5 pt-5 font-semibold">Shipments <span className="t-num text-muted">{rows.length}</span></h2>
            {rows.length === 0 ? <p className="t-small p-5">None.</p> : (
              <table className="table mt-2 min-w-[620px]">
                <thead><tr><th>Tracking</th><th>Route</th><th>Booked</th><th>Status</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.id}><td><Link href={`/admin/shipments/${r.id}`} className="t-mono link-u">{r.trackingNumber}</Link></td><td>{r.origin.city} → {r.destination.city}</td><td>{fmtDate(r.createdAt)}</td><td><ShipmentChip status={r.status} /></td></tr>)}</tbody>
              </table>
            )}
          </section>
          {quotes && (
            <section className="card overflow-x-auto" aria-labelledby="cq-h">
              <h2 id="cq-h" className="px-5 pt-5 font-semibold">Quote requests <span className="t-num text-muted">{qs.length}</span></h2>
              {qs.length === 0 ? <p className="t-small p-5">None.</p> : (
                <table className="table mt-2 min-w-[620px]">
                  <thead><tr><th>Reference</th><th>Route</th><th>Received</th><th>Status</th></tr></thead>
                  <tbody>{qs.map((q) => <tr key={q.id}><td><Link href={`/admin/quotes/${q.id}`} className="t-mono link-u">{q.reference}</Link></td><td>{q.origin?.city} → {q.destination?.city}</td><td>{fmtDate(q.createdAt)}</td><td><QuoteChip status={q.status} /></td></tr>)}</tbody>
                </table>
              )}
            </section>
          )}
          {msgs && (
            <section className="card p-5" aria-labelledby="cm-h">
              <h2 id="cm-h" className="font-semibold">Enquiries <span className="t-num text-muted">{ms.length}</span></h2>
              <ul className="mt-3 divide-y divide-line text-sm">
                {ms.map((m) => <li key={m.id} className="flex items-center justify-between gap-3 py-2.5"><Link href={`/admin/messages/${m.id}`} className="link-u">{m.category}</Link><span className="text-muted">{MESSAGE_STATUS_LABEL[m.status] ?? m.status} · {fmtDate(m.createdAt)}</span></li>)}
                {ms.length === 0 && <li className="t-small py-2">None.</li>}
              </ul>
            </section>
          )}
        </div>
        <section className="card h-fit p-5" aria-labelledby="ch-h">
          <h2 id="ch-h" className="font-semibold">History</h2>
          <ol className="mt-3 space-y-3 text-sm">
            {history.slice(0, 40).map((h, i) => <li key={i}><Link href={h.href} className="link-u">{h.text}</Link><span className="block text-xs text-muted">{fmtDateTime(h.at)}</span></li>)}
          </ol>
        </section>
      </div>
    </>
  );
}
