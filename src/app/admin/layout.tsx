import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessScreen } from "@/components/auth/AccessScreen";
import { AdminAuthGate } from "@/components/auth/AdminAuthGate";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { requireStaffPage } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/content";
import { adminDb } from "@/lib/firebase/admin";
import { ROLE_LABEL, can, type Permission } from "@/lib/rbac";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };

const ITEMS: (NavItem & { perm: Permission })[] = [
  { href: "/admin", label: "Overview", exact: true, perm: "dashboard.view" },
  { href: "/admin/quotes", label: "Quote requests", perm: "quotes.view" },
  { href: "/admin/shipments", label: "Shipments", perm: "shipments.view" },
  { href: "/admin/messages", label: "Messages", perm: "messages.view" },
  { href: "/admin/emails", label: "Email dispatch", perm: "emails.view" },
  { href: "/admin/rates", label: "Rate cards", perm: "rates.manage" },
  { href: "/admin/services", label: "Services", perm: "content.manage" },
  { href: "/admin/content", label: "Website content", perm: "content.manage" },
  { href: "/admin/users", label: "Staff access", perm: "users.manage" },
  { href: "/admin/audit", label: "Audit log", perm: "audit.view" },
  { href: "/admin/account", label: "My sign-in methods", perm: "dashboard.view" },
];

/**
 * Every admin request is authorized on the server before anything renders (requireStaffPage: session cookie
 * + authorized_users), and every page and action checks its own permission again. While that runs, the
 * "Verifying your access" screen streams first, so neither the admin nor a refusal flashes early.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AccessScreen />}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}

async function AdminFrame({ children }: { children: React.ReactNode }) {
  const s = await requireStaffPage();
  const role = s.profile.role;
  const [settings, newQuotes] = await Promise.all([
    getSettings(),
    can(role, "quotes.view") ? adminDb().collection("quotes").where("status", "==", "submitted").count().get().then((r) => r.data().count).catch(() => 0) : 0,
  ]);
  const items = ITEMS.filter((i) => can(role, i.perm)).map(({ perm, ...i }) => (i.href === "/admin/quotes" ? { ...i, badge: newQuotes } : i));
  return (
    <AppShell area="Admin" companyName={settings.companyName} items={items} user={{ name: s.profile.name, email: s.email, role: ROLE_LABEL[role] }} footerLink={{ href: "/", label: "Website" }}>
      <AdminAuthGate serverUid={s.uid}>{children}</AdminAuthGate>
    </AppShell>
  );
}
