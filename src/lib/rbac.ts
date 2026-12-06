/**
 * Role-based access control for staff. There are no customer accounts: every signed-in person is staff,
 * admitted by the `staffAccess` allowlist (lib/staff-access.ts). The server checks these on every action
 * (lib/server/auth.ts); the UI only uses them to hide what a role cannot do.
 *
 * `super_admin` is the owner role: the only one that manages staff access.
 */
export const ROLES = [
  "super_admin",
  "admin",
  "ops_manager",
  "logistics_staff",
  "support",
  "finance",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Administrator",
  admin: "Administrator",
  ops_manager: "Operations Manager",
  logistics_staff: "Logistics Staff",
  support: "Customer Support",
  finance: "Finance / Accounts",
};

export const PERMISSIONS = [
  "dashboard.view",
  "quotes.view",
  "quotes.price", // prepare and send quotations
  "quotes.convert",
  "shipments.view",
  "shipments.create",
  "shipments.update", // status, milestones, documents, notes
  "content.manage", // services, site settings, FAQs, legal
  "rates.manage",
  "emails.view",
  "emails.retry",
  "messages.view",
  "users.manage", // staff roles
  "audit.view",
  "finance.view",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL = new Set<Permission>(PERMISSIONS);

const MATRIX: Record<Role, Set<Permission>> = {
  super_admin: ALL,
  admin: new Set(PERMISSIONS.filter((p) => p !== "users.manage")),
  ops_manager: new Set<Permission>([
    "dashboard.view", "quotes.view", "quotes.price", "quotes.convert",
    "shipments.view", "shipments.create", "shipments.update",
    "emails.view", "emails.retry", "messages.view", "rates.manage",
  ]),
  logistics_staff: new Set<Permission>([
    "dashboard.view", "quotes.view", "shipments.view", "shipments.update",
  ]),
  support: new Set<Permission>([
    "dashboard.view", "quotes.view", "shipments.view",
    "messages.view", "emails.view", "emails.retry",
  ]),
  finance: new Set<Permission>([
    "dashboard.view", "quotes.view", "quotes.price", "shipments.view",
    "rates.manage", "finance.view",
  ]),
};

export function can(role: Role | undefined | null, perm: Permission) {
  if (!role) return false;
  return MATRIX[role]?.has(perm) ?? false;
}

export const isRole = (r: unknown): r is Role => typeof r === "string" && (ROLES as readonly string[]).includes(r);
export const isStaff = (role: Role | undefined | null) => isRole(role);
