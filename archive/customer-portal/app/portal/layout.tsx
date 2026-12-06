import type { Metadata } from "next";
import { AppShell } from "@/components/app/AppShell";
import { requireUser } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/content";
import { myNotifications } from "@/lib/server/portal";
import { ROLE_LABEL, isStaff } from "@/lib/rbac";

export const metadata: Metadata = { title: { default: "Portal", template: "%s · Portal" }, robots: { index: false, follow: false } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await requireUser("/portal");
  const [settings, notes] = await Promise.all([getSettings(), myNotifications(s.uid, 100)]);
  const unread = notes.filter((n) => !n.read).length;
  return (
    <AppShell
      area="Portal"
      companyName={settings.companyName}
      user={{ name: s.profile.name, email: s.email, role: ROLE_LABEL[s.profile.role] }}
      footerLink={isStaff(s.profile.role) ? { href: "/admin", label: "Admin" } : { href: "/", label: "Website" }}
      items={[
        { href: "/portal", label: "Overview", exact: true },
        { href: "/portal/shipments", label: "Shipments" },
        { href: "/portal/quotes", label: "Quotations" },
        { href: "/portal/notifications", label: "Notifications", badge: unread },
        { href: "/portal/support", label: "Support" },
        { href: "/portal/settings", label: "Account settings" },
      ]}
    >
      {children}
    </AppShell>
  );
}
