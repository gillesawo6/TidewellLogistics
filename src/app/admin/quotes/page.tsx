import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { Filters } from "@/components/admin/Filters";
import { QuoteChip } from "@/components/ui/Status";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { MODE_LABEL, QUOTE_STATUSES, QUOTE_STATUS_LABEL, type Quote } from "@/lib/domain";
import { fmtDate, fmtMoney } from "@/lib/site";

export const metadata = { title: "Quote requests" };

export default async function AdminQuotes({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireStaffPage("quotes.view");
  const { q, status } = await searchParams;
  let query = adminDb().collection("quotes").orderBy("createdAt", "desc").limit(500);
  if (status && (QUOTE_STATUSES as readonly string[]).includes(status)) query = adminDb().collection("quotes").where("status", "==", status).limit(500);
  const snap = await query.get();
  let list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Quote).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (q) {
    const n = q.toLowerCase();
    list = list.filter((x) => [x.reference, x.contact.name, x.contact.email, x.contact.company, x.origin.city, x.destination.city, x.origin.countryName, x.destination.countryName].some((v) => v?.toLowerCase().includes(n)));
  }
  return (
    <>
      <PageTitle title="Quote requests" lead={`${list.length} shown`} />
      <Filters q={q} status={status} placeholder="Reference, name, email, city…" options={QUOTE_STATUSES.map((s) => [s, QUOTE_STATUS_LABEL[s]])} />
      {list.length === 0 ? <Empty title="No quote requests match." /> : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[860px]">
            <thead><tr><th>Reference</th><th>Customer</th><th>Route</th><th>Method</th><th>Received</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td><Link href={`/admin/quotes/${x.id}`} className="t-mono link-u font-medium">{x.reference}</Link></td>
                  <td><span className="block font-medium">{x.contact.name}</span><span className="t-small">{x.contact.company || x.contact.email}</span></td>
                  <td>{x.origin.city}, {x.origin.countryCode} → {x.destination.city}, {x.destination.countryCode}</td>
                  <td>{MODE_LABEL[x.mode]}</td>
                  <td>{fmtDate(x.createdAt)}</td>
                  <td className="t-num">{x.quotation ? fmtMoney(x.quotation.total, x.quotation.currency) : "—"}</td>
                  <td><QuoteChip status={x.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
