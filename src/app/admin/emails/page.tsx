import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { ButtonAction } from "@/components/admin/SmallForms";
import { requireStaffPage, hasPerm } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { TEMPLATE_NAMES } from "@/lib/email/templates";
import type { EmailRecord, EmailStatus } from "@/lib/domain";
import { fmtDateTime } from "@/lib/site";
import { retryEmailAction } from "../actions";

export const metadata = { title: "Email dispatch" };
const TONE: Record<EmailStatus, string> = { queued: "chip-neutral", sending: "chip-progress", sent: "chip-ok", delivered: "chip-ok", bounced: "chip-danger", failed: "chip-danger", captured: "chip-warn" };
const STATUSES: EmailStatus[] = ["queued", "sending", "sent", "delivered", "captured", "failed", "bounced"];

export default async function Emails({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const s = await requireStaffPage("emails.view");
  const { status } = await searchParams;
  const col = adminDb().collection("emails");
  const snap = status && STATUSES.includes(status as EmailStatus) ? await col.where("status", "==", status).limit(300).get() : await col.orderBy("createdAt", "desc").limit(300).get();
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as EmailRecord).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const provider = (process.env.EMAIL_PROVIDER ?? "file").toLowerCase();
  return (
    <>
      <PageTitle title="Email dispatch" lead="Every transactional email, its delivery status and errors." />
      <div className={`mb-6 rounded-2xl px-4 py-3 text-sm ${provider === "file" ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok"}`}>
        Provider: <span className="font-semibold">{provider}</span>
        {provider === "file" && " — development mode. Messages are written to the .mail-outbox folder on the server and marked “captured”; nothing reaches customers. Set EMAIL_PROVIDER to resend or smtp to send for real."}
      </div>
      <nav aria-label="Filter by status" className="mb-5 flex flex-wrap gap-2">
        <Link href="/admin/emails" className={`btn btn-sm ${!status ? "btn-primary" : "btn-secondary"}`}>All</Link>
        {STATUSES.map((st) => <Link key={st} href={`/admin/emails?status=${st}`} className={`btn btn-sm ${status === st ? "btn-primary" : "btn-secondary"}`}>{st}</Link>)}
      </nav>
      {list.length === 0 ? <Empty title="No emails here yet." /> : (
        <div className="card overflow-x-auto">
          <table className="table min-w-[900px]">
            <thead><tr><th>Subject</th><th>To</th><th>Template</th><th>Created</th><th>Attempts</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td className="max-w-[280px]"><span className="block truncate font-medium">{e.subject}</span>{e.lastError && <span className="block truncate text-xs text-danger">{e.lastError}</span>}</td>
                  <td>{e.to}</td><td className="t-mono text-xs">{e.template}</td><td>{fmtDateTime(e.createdAt)}</td><td className="t-num">{e.attempts}</td>
                  <td><span className={`chip ${TONE[e.status]}`}>{e.status}</span></td>
                  <td>{hasPerm(s, "emails.retry") && ["failed", "queued", "bounced"].includes(e.status) && <ButtonAction action={retryEmailAction} fields={{ id: e.id }} label="Retry" pending="Retrying…" success="Sent." />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section className="mt-10">
        <h2 className="mb-3 font-semibold">Templates</h2>
        <ul className="flex flex-wrap gap-2">{TEMPLATE_NAMES.map((t) => <li key={t}><Link className="btn btn-secondary btn-sm t-mono" href={`/admin/emails/preview/${t}`}>{t}</Link></li>)}</ul>
      </section>
    </>
  );
}
