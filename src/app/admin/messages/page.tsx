import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { Filters } from "@/components/admin/Filters";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { fmtDateTime } from "@/lib/site";
import { MESSAGE_STATUS_LABEL } from "@/lib/domain";

export const metadata = { title: "Enquiries" };

const TONE: Record<string, string> = { new: "chip-accent", in_progress: "chip-progress", handled: "chip-ok" };

export default async function Messages({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireStaffPage("messages.view");
  const { q, status } = await searchParams;
  const snap = await adminDb().collection("messages").orderBy("createdAt", "desc").limit(500).get();
  let list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as { name: string; email: string; phone?: string; category: string; message: string; status: string; createdAt: string; assignedTo?: string; handledBy?: string }) }));
  const counts = { new: list.filter((m) => m.status === "new").length, in_progress: list.filter((m) => m.status === "in_progress").length };
  if (status && status in MESSAGE_STATUS_LABEL) list = list.filter((m) => m.status === status);
  if (q) {
    const n = q.toLowerCase();
    list = list.filter((m) => [m.name, m.email, m.phone, m.category, m.message].some((v) => v?.toLowerCase().includes(n)));
  }
  return (
    <>
      <PageTitle title="Enquiries" lead={`From the contact page. ${counts.new} new · ${counts.in_progress} in progress.`} />
      <Filters q={q} status={status} placeholder="Name, email, topic, words in the message…" options={Object.entries(MESSAGE_STATUS_LABEL)} />
      {list.length === 0 ? <Empty title={snap.empty ? "No enquiries yet." : "No enquiries match."} /> : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[820px]">
            <thead><tr><th>From</th><th>Topic</th><th>Message</th><th>Received</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <td><Link href={`/admin/messages/${m.id}`} className="link-u font-medium">{m.name}</Link><span className="t-small block">{m.email}</span></td>
                  <td className="whitespace-nowrap">{m.category}</td>
                  <td className="max-w-[340px]"><span className="line-clamp-2 text-sm text-ink-2">{m.message}</span></td>
                  <td className="whitespace-nowrap text-sm">{fmtDateTime(m.createdAt)}</td>
                  <td>
                    <span className={`chip ${TONE[m.status] ?? "chip-neutral"}`}>{MESSAGE_STATUS_LABEL[m.status] ?? m.status}</span>
                    {m.status === "in_progress" && m.assignedTo && <span className="t-small block">{m.assignedTo}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
