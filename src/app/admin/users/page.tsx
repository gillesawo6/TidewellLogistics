import { PageTitle } from "@/components/app/AppShell";
import { StaffAccessManager } from "@/components/admin/StaffAccessManager";
import { requireStaffPage } from "@/lib/server/auth";
import { PERMISSIONS, ROLES, ROLE_LABEL, can } from "@/lib/rbac";

export const metadata = { title: "Staff access" };

export default async function Users() {
  const s = await requireStaffPage("users.manage", "/admin/users");
  return (
    <>
      <PageTitle
        title="Staff access"
        lead="Who can sign in to the admin, with which role and which sign-in methods. Changes apply at once; a disabled or revoked person is signed out of any open admin."
      />
      <StaffAccessManager me={{ uid: s.uid, email: s.email }} />
      <section className="card mt-6 overflow-x-auto">
        <h2 className="px-5 pt-5 font-semibold">What each role can do</h2>
        <table className="table mt-2 min-w-[900px] text-xs">
          <thead><tr><th>Permission</th>{ROLES.map((r) => <th key={r}>{ROLE_LABEL[r]}</th>)}</tr></thead>
          <tbody>{PERMISSIONS.map((p) => <tr key={p}><td className="t-mono">{p}</td>{ROLES.map((r) => <td key={r} className="text-center">{can(r, p) ? "✓" : ""}</td>)}</tr>)}</tbody>
        </table>
      </section>
    </>
  );
}
