import Link from "next/link";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { requireUser } from "@/lib/server/auth";
import { myNotifications } from "@/lib/server/portal";
import { fmtDateTime } from "@/lib/site";
import { markAllRead } from "../actions";

export const metadata = { title: "Notifications" };

export default async function Notifications() {
  const s = await requireUser();
  const notes = await myNotifications(s.uid, 100);
  const unread = notes.some((n) => !n.read);
  return (
    <>
      <PageTitle
        title="Notifications"
        lead="Every update on your quotations and shipments."
        actions={unread ? <form action={markAllRead}><button className="btn btn-secondary">Mark all as read</button></form> : null}
      />
      {notes.length === 0 ? (
        <Empty title="Nothing yet" body="We'll post an update here each time a quotation or shipment changes." />
      ) : (
        <ul className="card divide-y divide-line">
          {notes.map((n) => (
            <li key={n.id}>
              <Link href={n.href ?? "#"} className="flex gap-4 px-5 py-4 hover:bg-[#faf8f4]">
                <span aria-hidden className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-accent"}`} />
                <span className="min-w-0">
                  <span className="block font-medium">{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</span>
                  <span className="t-small block">{n.body}</span>
                  <span className="mt-1 block text-xs text-muted">{fmtDateTime(n.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
