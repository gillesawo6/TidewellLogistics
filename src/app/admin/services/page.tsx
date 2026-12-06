import Link from "next/link";
import { PageTitle } from "@/components/app/AppShell";
import { requireStaffPage } from "@/lib/server/auth";
import { getServices, invalidateContent } from "@/lib/server/content";
import { MODE_LABEL } from "@/lib/domain";

export const metadata = { title: "Services" };

export default async function AdminServices() {
  await requireStaffPage("content.manage");
  invalidateContent();
  const list = await getServices({ includeDrafts: true });
  return (
    <>
      <PageTitle title="Services" lead="What appears on the Services pages, the navigation and the homepage." actions={<Link href="/admin/services/new" className="btn btn-primary">Add a service</Link>} />
      <div className="card overflow-x-auto">
        <table className="table min-w-[640px]">
          <thead><tr><th>Order</th><th>Service</th><th>Quote method</th><th>Status</th></tr></thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.slug}>
                <td className="t-num">{s.order}</td>
                <td><Link href={`/admin/services/${s.slug}`} className="link-u font-medium">{s.title}</Link><span className="t-small block">/services/{s.slug}</span></td>
                <td>{s.mode ? MODE_LABEL[s.mode] : "—"}</td>
                <td><span className={`chip ${s.published ? "chip-ok" : "chip-neutral"}`}>{s.published ? "Published" : "Draft"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
