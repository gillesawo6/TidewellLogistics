import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessScreen } from "@/components/auth/AccessScreen";
import { AdminAuthGate } from "@/components/auth/AdminAuthGate";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { CommandPalette } from "@/components/admin/CommandPalette";
import { ProfileBadge } from "@/components/admin/ProfileBadge";
import { UtcClock } from "@/components/admin/UtcClock";
import { requireStaffPage } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/content";
import { adminDb } from "@/lib/firebase/admin";
import { ROLE_LABEL, can, type Permission } from "@/lib/rbac";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };

const ITEMS: (NavItem & { perm: Permission })[] = [
  { href: "/admin", icon: "dashboard", label: "Operations", exact: true, perm: "dashboard.view", group: "Operations" },
  { href: "/admin/shipments", icon: "shipments", label: "Shipments", perm: "shipments.view", group: "Operations" },
  { href: "/admin/map", icon: "map", label: "Operations map", perm: "shipments.view", group: "Operations" },
  { href: "/admin/quotes", icon: "quotes", label: "Quote requests", perm: "quotes.view", group: "Incoming work" },
  { href: "/admin/messages", icon: "enquiries", label: "Enquiries", perm: "messages.view", group: "Incoming work" },
  { href: "/admin/customers", icon: "customers", label: "Customers", perm: "shipments.view", group: "Incoming work" },
  { href: "/admin/emails", icon: "emails", label: "Email dispatch", perm: "emails.view", group: "Incoming work" },
  { href: "/admin/rates", icon: "rates", label: "Rate cards", perm: "rates.manage", group: "Configuration" },
  { href: "/admin/services", icon: "services", label: "Services", perm: "content.manage", group: "Configuration" },
  { href: "/admin/content", icon: "content", label: "Website content", perm: "content.manage", group: "Configuration" },
  { href: "/admin/users", icon: "staff", label: "Staff access", perm: "users.manage", group: "Administration" },
  { href: "/admin/audit", icon: "audit", label: "Audit log", perm: "audit.view", group: "Administration" },
  { href: "/admin/account", icon: "account", label: "My sign-in methods", perm: "dashboard.view", group: "Administration" },
];

/** A cheap count for a sidebar badge; a failed count shows no badge rather than breaking the admin. */
const countWhere = (col: string, field: string, value: string) =>
  adminDb().collection(col).where(field, "==", value).count().get().then((r) => r.data().count).catch(() => 0);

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
  const [settings, newQuotes, newMessages, delayed] = await Promise.all([
    getSettings(),
    can(role, "quotes.view") ? countWhere("quotes", "status", "submitted") : 0,
    can(role, "messages.view") ? countWhere("messages", "status", "new") : 0,
    can(role, "shipments.view") ? countWhere("shipments", "status", "exception") : 0,
  ]);
  const badges: Record<string, number> = { "/admin/quotes": newQuotes, "/admin/messages": newMessages, "/admin/shipments": delayed };
  const items = ITEMS.filter((i) => can(role, i.perm)).map(({ perm, ...i }) => ({ ...i, badge: badges[i.href] }));
  return (
    <AppShell area="Admin" companyName={settings.companyName} items={items} user={{ name: s.profile.name, email: s.email, role: ROLE_LABEL[role] }} footerLink={{ href: "/", label: "Website" }}>
      <div className="mb-6 flex items-center justify-end gap-2 sm:gap-3">
        <div className="min-w-0 flex-1 sm:flex-none">
          <CommandPalette nav={items.map(({ href, label }) => ({ href, label }))} />
        </div>
        <UtcClock />
        <ProfileBadge uid={s.uid} name={s.profile.name} email={s.email} role={ROLE_LABEL[role]} />
      </div>
      <AdminAuthGate serverUid={s.uid}>{children}</AdminAuthGate>
    </AppShell>
  );
}
