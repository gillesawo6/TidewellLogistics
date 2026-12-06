import { PageTitle, Empty } from "@/components/app/AppShell";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { fmtDateTime } from "@/lib/site";

export const metadata = { title: "Audit log" };

export default async function Audit() {
  await requireStaffPage("audit.view");
  const snap = await adminDb().collection("auditLogs").orderBy("at", "desc").limit(300).get();
  return (
    <>
      <PageTitle title="Audit log" lead="Sensitive actions: pricing, bookings, status changes, roles, content and suspensions." />
      {snap.empty ? <Empty title="Nothing recorded yet." /> : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[860px]">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
            <tbody>
              {snap.docs.map((d) => (
                <tr key={d.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(d.get("at"))}</td>
                  <td>{d.get("actorEmail") ?? "customer / system"}<span className="t-small block">{d.get("actorRole") ?? ""}</span></td>
                  <td className="t-mono text-xs">{d.get("action")}</td>
                  <td className="t-mono text-xs">{d.get("target")?.kind}/{d.get("target")?.id}</td>
                  <td className="max-w-[320px] truncate text-xs text-muted">{d.get("details") ? JSON.stringify(d.get("details")) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
