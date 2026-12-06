/**
 * The staff authorization list, as data and as a decision. No Firebase imports here, so the same rule runs
 * in the browser (components/auth/access.ts, AdminAuthGate), in the session route, on every server request
 * (lib/server/auth.ts) and in tests (scripts/test-staff-access.ts). firestore.rules mirrors it (isActiveStaff).
 * No blocking functions are used: this project is client-side Firebase only (see README, Staff sign-in).
 *
 * Firestore: `authorized_users/{Firebase Auth UID}`. The UID is the identity; the email is kept for display
 * and lookups. Records are written only by the owner (role super_admin): in the Firebase Console, or from
 * Admin → Staff access under firestore.rules. Nobody can create or edit their own record.
 */
import { isRole, type Role } from "./rbac.ts"; // explicit extension so scripts/test-staff-access.ts runs under plain Node

export const AUTHZ_COLLECTION = "authorized_users";

export const PROVIDERS = ["password", "google.com"] as const;
export type Provider = (typeof PROVIDERS)[number];
export const PROVIDER_LABEL: Record<Provider, string> = { password: "Email and password", "google.com": "Google" };
export const isProvider = (p: unknown): p is Provider => typeof p === "string" && (PROVIDERS as readonly string[]).includes(p);

/** active: may sign in. disabled: suspended for now, can be restored. revoked: access removed. */
export const STATUSES = ["active", "disabled", "revoked"] as const;
export type AccessStatus = (typeof STATUSES)[number];

/** Timestamps are Firestore Timestamps in the database; ISO strings once read on the server. */
export type AuthorizedUser = {
  email: string;
  displayName: string;
  role: Role;
  status: AccessStatus;
  allowedProviders: Provider[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy?: string;
  lastSignInAt?: string;
};

/** Emails are compared trimmed and lowercased everywhere. */
export const normalizeEmail = (e: string) => e.trim().toLowerCase();

export type DenyReason = "not_authorized" | "disabled" | "invalid_role" | "provider_not_allowed" | "email_mismatch";
export type AccessDecision = { ok: true; role: Role } | { ok: false; reason: DenyReason };

/** What the person is told. Their own account's state only; never the list, roles or rules. */
export type PublicOutcome = "not_authorized" | "disabled";
export const publicOutcome = (r: DenyReason): PublicOutcome => (r === "disabled" ? "disabled" : "not_authorized");

/**
 * Decides whether a signed-in Firebase user may enter the staff portal. The record is looked up by the
 * user's UID, so a second Firebase account with the same email never matches someone else's record.
 * - It must exist and be active (disabled and revoked both deny).
 * - Its role must be a known one: a mistyped role grants nothing.
 * - The sign-in method must be one the record allows.
 * - The token's email must still be the recorded email (an account whose email changed is re-checked by an admin).
 */
export function evaluateAccess(
  record: Partial<AuthorizedUser> | null | undefined,
  who: { email: string | null | undefined; provider: string | null | undefined },
): AccessDecision {
  if (!record) return { ok: false, reason: "not_authorized" };
  if (record.status !== "active") return { ok: false, reason: record.status === "disabled" || record.status === "revoked" ? "disabled" : "not_authorized" };
  if (!isRole(record.role)) return { ok: false, reason: "invalid_role" };
  const allowed = Array.isArray(record.allowedProviders) ? record.allowedProviders.filter(isProvider) : [];
  if (!who.provider || !allowed.includes(who.provider as Provider)) return { ok: false, reason: "provider_not_allowed" };
  if (!record.email || !who.email || normalizeEmail(record.email) !== normalizeEmail(who.email)) return { ok: false, reason: "email_mismatch" };
  return { ok: true, role: record.role };
}
