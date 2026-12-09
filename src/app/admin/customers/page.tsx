import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { loadOpsRows } from "@/lib/server/ops";
import { isOpenStatus } from "@/lib/domain";
import { fmtDate } from "@/lib/site";

export const metadata = { title: "Customers" };

type Customer = { email: string; name: string; company: string; phone: string; shipments: number; open: number; quotes: number; enquiries: number; last: string };

/**
 * Customers are not a separate collection: there are no customer accounts. A customer is an email address that
 * appears on shipments, quote requests or enquiries, so the directory is built from those records and can never
 * drift from them or duplicate them.
 */
export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string }> }) {
  await requireStaffPage("shipments.view", "/admin/customers");
  const { q, sort } = await searchParams;
  const db = adminDb();
  const [ops, quotes, msgs] = await Promise.all([
    loadOpsRows(),
    db.collection("quotes").select("contact", "createdAt").orderBy("createdAt", "desc").limit(2000).get(),
    db.collection("messages").select("email", "name", "phone", "createdAt").orderBy("createdAt", "desc").limit(1000).get(),
  ]);
  const map = new Map<string, Customer>();
  const touch = (emailRaw: string | undefined, at: string, patch: Partial<Customer>) => {
    const email = emailRaw?.trim().toLowerCase();
    if (!email) return null;
    const c = map.get(email) ?? { email, name: "", company: "", phone: "", shipments: 0, open: 0, quotes: 0, enquiries: 0, last: "" };
    if (!c.name && patch.name) c.name = patch.name;
    if (!c.company && patch.company) c.company = patch.company;
    if (!c.phone && patch.phone) c.phone = patch.phone;
    if (at > c.last) c.last = at;
    map.set(email, c);
    return c;
  };
  ops.rows.forEach((r) => { const c = touch(r.customerEmail, r.lastEventAt, { name: r.customerName }); if (c) { c.shipments++; if (isOpenStatus(r.status)) c.open++; } });
  quotes.docs.forEach((d) => { const ct = d.get("contact") ?? {}; const c = touch(ct.email, d.get("createdAt"), { name: ct.name, company: ct.company, phone: ct.phone }); if (c) c.quotes++; });
  msgs.docs.forEach((d) => { const c = touch(d.get("email"), d.get("createdAt"), { name: d.get("name"), phone: d.get("phone") }); if (c) c.enquiries++; });

  let list = [...map.values()];
  if (q) {
    const n = q.toLowerCase();
    list = list.filter((c) => [c.email, c.name, c.company, c.phone].some((v) => v.toLowerCase().includes(n)));
  }
  list.sort(sort === "name" ? (a, b) => (a.name || a.email).localeCompare(b.name || b.email) : sort === "shipments" ? (a, b) => b.shipments - a.shipments : (a, b) => b.last.localeCompare(a.last));

  return (
    <>
      <PageTitle title="Customers" lead={`${list.length} customer${list.length === 1 ? "" : "s"}, from shipments, quote requests and enquiries. One row per email address.`} />
      <form className="mb-5 flex flex-col gap-2 sm:flex-row" role="search">
        <label className="sr-only" htmlFor="c-q">Search customers</label>
        <input id="c-q" name="q" defaultValue={q} placeholder="Name, company, email, phone…" className="input sm:max-w-sm" />
        <label className="sr-only" htmlFor="c-sort">Sort</label>
        <select id="c-sort" name="sort" defaultValue={sort ?? ""} className="input sm:max-w-[200px]">
          <option value="">Most recent activity</option>
          <option value="name">Name</option>
          <option value="shipments">Most shipments</option>
        </select>
        <button className="btn btn-secondary">Search</button>
      </form>
      {list.length === 0 ? <Empty title={map.size ? "No customers match." : "No customers yet."} body={map.size ? undefined : "Customers appear here once a quote request, enquiry or shipment names them."} /> : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[820px]">
            <thead><tr><th>Customer</th><th>Contact</th><th className="text-right">Shipments</th><th className="text-right">Quotes</th><th className="text-right">Enquiries</th><th>Last activity</th></tr></thead>
            <tbody>
              {list.slice(0, 300).map((c) => (
                <tr key={c.email}>
                  <td><Link href={`/admin/customers/${encodeURIComponent(c.email)}`} className="link-u font-medium">{c.name || c.email}</Link>{c.company && <span className="t-small block">{c.company}</span>}</td>
                  <td className="text-sm">{c.email}{c.phone && <span className="t-small block">{c.phone}</span>}</td>
                  <td className="t-num text-right">{c.shipments}{c.open > 0 && <span className="t-small block">{c.open} open</span>}</td>
                  <td className="t-num text-right">{c.quotes}</td>
                  <td className="t-num text-right">{c.enquiries}</td>
                  <td className="whitespace-nowrap">{fmtDate(c.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length > 300 && <p className="t-small p-4">Showing 300 of {list.length}. Search to narrow the list.</p>}
        </div>
      )}
    </>
  );
}
