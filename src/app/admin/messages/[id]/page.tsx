import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/AppShell";
import { ButtonAction, NoteForm } from "@/components/admin/SmallForms";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { fmtDateTime } from "@/lib/site";
import { addNoteAction, messageStatusAction } from "../../actions";
import { MESSAGE_STATUS_LABEL } from "@/lib/domain";

export default async function Message({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage("messages.view");
  const { id } = await params;
  const ref = adminDb().collection("messages").doc(id);
  const [doc, notes] = await Promise.all([ref.get(), ref.collection("notes").orderBy("at", "desc").get()]);
  if (!doc.exists) notFound();
  const m = doc.data() as { name: string; email: string; phone?: string; category: string; message: string; status: string; createdAt: string; assignedTo?: string; handledBy?: string; handledAt?: string };
  const next: [string, string][] = m.status === "new" ? [["in_progress", "Start working on it"], ["handled", "Mark handled"]] : m.status === "in_progress" ? [["handled", "Mark handled"], ["new", "Back to new"]] : [["in_progress", "Reopen"]];

  return (
    <>
      <Link href="/admin/messages" className="link-u text-sm text-muted">← Enquiries</Link>
      <div className="mt-3">
        <PageTitle title={m.name} lead={<>{m.category} · received {fmtDateTime(m.createdAt)}</>} actions={<span className="chip chip-neutral">{MESSAGE_STATUS_LABEL[m.status] ?? m.status}</span>} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="sr-only">Message</h2>
            <p className="whitespace-pre-line text-[0.98rem] leading-relaxed">{m.message}</p>
          </section>
          <section className="card p-6" aria-labelledby="n-h">
            <h2 id="n-h" className="font-semibold">Internal notes</h2>
            <p className="t-small mt-1">What was said or done. Replies themselves go out from your own email.</p>
            <ul className="mb-4 mt-3 space-y-3 text-sm">
              {notes.docs.map((n) => <li key={n.id} className="rounded-xl bg-surface-2/60 p-3"><p className="whitespace-pre-line">{n.get("body")}</p><p className="mt-1 text-xs text-muted">{n.get("by")} · {fmtDateTime(n.get("at"))}</p></li>)}
              {notes.empty && <li className="t-small">No notes yet.</li>}
            </ul>
            <NoteForm action={addNoteAction} id={id} kind="messages" />
          </section>
        </div>
        <div className="space-y-6">
          <section className="card space-y-2 p-6 text-sm">
            <h2 className="font-semibold">Contact</h2>
            <p><a className="link-u" href={`mailto:${m.email}`}>{m.email}</a></p>
            {m.phone && <p>{m.phone}</p>}
            <Link href={`/admin/customers/${encodeURIComponent(m.email.toLowerCase())}`} className="link-u inline-block">Shipments and requests from this address</Link>
          </section>
          <section className="card space-y-3 p-6">
            <h2 className="font-semibold">Progress</h2>
            {m.assignedTo && m.status !== "new" && <p className="t-small">Picked up by {m.assignedTo}</p>}
            {m.status === "handled" && <p className="t-small">Handled by {m.handledBy ?? "staff"}{m.handledAt ? ` on ${fmtDateTime(m.handledAt)}` : ""}</p>}
            <div className="flex flex-wrap gap-2">
              {next.map(([status, label], i) => <ButtonAction key={status} action={messageStatusAction} fields={{ id, status }} label={label} className={`btn btn-sm ${i === 0 ? "btn-primary" : "btn-secondary"}`} success="Status updated" />)}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
