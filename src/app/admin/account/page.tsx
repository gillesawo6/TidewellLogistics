import { PageTitle } from "@/components/app/AppShell";
import { SignInMethods } from "@/components/auth/SignInMethods";
import { requireStaffPage } from "@/lib/server/auth";

export const metadata = { title: "My sign-in methods" };

export default async function AccountPage() {
  await requireStaffPage("dashboard.view", "/admin/account");
  return (
    <>
      <PageTitle title="My sign-in methods" lead="Use Google, a password, or both. Both open the same account." />
      <SignInMethods />
    </>
  );
}
