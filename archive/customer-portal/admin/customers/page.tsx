import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import type { UserProfile } from "@/lib/domain";
import { fmtDate } from "@/lib/site";

export const metadata = { title: "Customers" };

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireStaffPage("customers.view");
  const { q } = await searchParams;
  const snap = await adminDb().collection("users").where("role", "==", "customer").limit(1000).get();
  let list = snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as UserProfile).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (q) { const n = q.toLowerCase(); list = list.filter((u) => [u.name, u.email, u.company, u.phone].some((v) => v?.toLowerCase().includes(n))); }
  return (
    <>
      <PageTitle title="Customers" lead={`${list.length} accounts`} />
      <form className="mb-5 flex gap-2" role="search"><label htmlFor="cq" className="sr-only">Search customers</label><input id="cq" name="q" defaultValue={q} className="input max-w-sm" placeholder="Name, email, company, phone…" /><button className="btn btn-secondary">Search</button></form>
      {list.length === 0 ? <Empty title="No customers match." /> : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[720px]">
            <thead><tr><th>Name</th><th>Email</th><th>Company</th><th>Joined</th><th>Email confirmed</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.uid}>
                  <td><Link href={`/admin/customers/${u.uid}`} className="link-u font-medium">{u.name}</Link></td>
                  <td>{u.email}</td><td>{u.company ?? "—"}</td><td>{fmtDate(u.createdAt)}</td>
                  <td>{u.emailVerified ? "Yes" : "No"}</td>
                  <td><span className={`chip ${u.status === "active" ? "chip-ok" : "chip-danger"}`}>{u.status === "active" ? "Active" : "Suspended"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
