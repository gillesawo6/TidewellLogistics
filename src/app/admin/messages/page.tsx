import { PageTitle, Empty } from "@/components/app/AppShell";
import { ButtonAction } from "@/components/admin/SmallForms";
import { requireStaffPage } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { fmtDateTime } from "@/lib/site";
import { messageStatusAction } from "../actions";

export const metadata = { title: "Messages" };

export default async function Messages() {
  await requireStaffPage("messages.view");
  const snap = await adminDb().collection("messages").orderBy("createdAt", "desc").limit(200).get();
  return (
    <>
      <PageTitle title="Contact messages" lead="From the contact page and the portal's support form." />
      {snap.empty ? <Empty title="No messages yet." /> : (
        <ul className="space-y-3">
          {snap.docs.map((d) => (
            <li key={d.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{d.get("name")} <span className="font-normal text-muted">· {d.get("category")}</span></p>
                  <p className="t-small"><a className="link-u" href={`mailto:${d.get("email")}`}>{d.get("email")}</a>{d.get("phone") ? ` · ${d.get("phone")}` : ""} · {fmtDateTime(d.get("createdAt"))}</p>
                </div>
                <span className={`chip ${d.get("status") === "new" ? "chip-accent" : "chip-ok"}`}>{d.get("status") === "new" ? "New" : `Handled by ${d.get("handledBy")}`}</span>
              </div>
              <p className="mt-3 whitespace-pre-line text-[0.95rem]">{d.get("message")}</p>
              <div className="mt-4">
                <ButtonAction action={messageStatusAction} fields={{ id: d.id, status: d.get("status") === "new" ? "handled" : "new" }} label={d.get("status") === "new" ? "Mark handled" : "Reopen"} success="Updated." />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
