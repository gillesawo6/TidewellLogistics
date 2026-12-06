import { PageTitle } from "@/components/app/AppShell";
import { requireUser } from "@/lib/server/auth";
import { ProfileForms } from "./ProfileForms";

export const metadata = { title: "Account settings" };

export default async function Settings() {
  const s = await requireUser();
  return (
    <>
      <PageTitle title="Account settings" lead="Your details, how we contact you and your password." />
      <ProfileForms profile={{ name: s.profile.name, phone: s.profile.phone ?? "", company: s.profile.company ?? "", email: s.email, notify: s.profile.notify }} />
    </>
  );
}
