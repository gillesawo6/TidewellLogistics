import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { QuoteChip } from "@/components/ui/Status";
import { requireUser } from "@/lib/server/auth";
import { myQuotes } from "@/lib/server/portal";
import { MODE_LABEL } from "@/lib/domain";
import { fmtDate, fmtMoney } from "@/lib/site";

export const metadata = { title: "Quotations" };

export default async function MyQuotes() {
  const s = await requireUser();
  const quotes = await myQuotes(s.uid);
  return (
    <>
      <PageTitle title="Quotations" lead="Requests you've sent and the prices we've quoted." actions={<Link href="/quote" className="btn btn-accent">New request</Link>} />
      {quotes.length === 0 ? (
        <Empty title="No quote requests yet" body="Send your first request and the quotation will appear here." action={<Link href="/quote" className="btn btn-primary btn-sm">Request a quote</Link>} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[640px]">
            <thead><tr><th>Reference</th><th>Route</th><th>Method</th><th>Requested</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q.id}>
                  <td><Link href={`/portal/quotes/${q.id}`} className="t-mono link-u font-medium">{q.reference}</Link></td>
                  <td>{q.origin.city} → {q.destination.city}</td>
                  <td>{MODE_LABEL[q.mode]}</td>
                  <td>{fmtDate(q.createdAt)}</td>
                  <td className="t-num">{q.quotation ? fmtMoney(q.quotation.total, q.quotation.currency) : "—"}</td>
                  <td><QuoteChip status={q.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
