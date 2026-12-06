import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { can, type Permission, type Role } from "@/lib/rbac";
import { evaluateAccess, normalizeEmail, publicOutcome, type AuthorizedUser, type PublicOutcome } from "@/lib/staff-access";
import { getAuthorizedUser } from "./staff";
import type { UserProfile } from "@/lib/domain";

export const SESSION_COOKIE = "__session";
export const SESSION_DAYS = 5;

export type SessionUser = { uid: string; email: string; emailVerified: boolean; profile: UserProfile };

export class ActionError extends Error {
  constructor(message: string, public code: "unauthenticated" | "forbidden" | "invalid" | "not_found" | "conflict" | "rate_limited" = "invalid") {
    super(message);
  }
}

export type SessionCheck =
  | { ok: true; session: SessionUser }
  | { ok: false; outcome: "signed_out" | PublicOutcome | "error" };

/**
 * The one authorization check, run once per request (React cache) for pages, actions and APIs:
 * 1. verify the session cookie with Firebase, including revocation;
 * 2. read `authorized_users/{uid}`;
 * 3. decide with evaluateAccess (status, role, sign-in method, email).
 * The role comes only from that document: never from token claims, the browser, a URL or a profile.
 * A lookup that fails is reported as "error" and never treated as access.
 */
export const checkSession = cache(async (): Promise<SessionCheck> => {
  const jar = await cookies();
  const cookie = jar.get(SESSION_COOKIE)?.value;
  if (!cookie) return { ok: false, outcome: "signed_out" };
  let decoded: Awaited<ReturnType<ReturnType<typeof adminAuth>["verifySessionCookie"]>>;
  try {
    decoded = await adminAuth().verifySessionCookie(cookie, true);
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    // Expired, revoked or disabled sessions end the session; anything else is an outage, not a verdict.
    if (code.startsWith("auth/")) return { ok: false, outcome: code === "auth/user-disabled" ? "disabled" : "signed_out" };
    console.error("[session] verify failed", e);
    return { ok: false, outcome: "error" };
  }
  let record: AuthorizedUser | null;
  try {
    record = await getAuthorizedUser(decoded.uid);
  } catch (e) {
    console.error("[session] authorization lookup failed", e);
    return { ok: false, outcome: "error" };
  }
  const d = evaluateAccess(record, { email: decoded.email, provider: decoded.firebase?.sign_in_provider });
  if (!d.ok || !record) return { ok: false, outcome: d.ok ? "not_authorized" : publicOutcome(d.reason) };
  const email = normalizeEmail(record.email);
  const profile: UserProfile = {
    uid: decoded.uid,
    email,
    name: record.displayName || email,
    role: d.role,
    status: "active",
    notify: { quoteUpdates: false, shipmentUpdates: false, marketing: false },
    createdAt: record.createdAt,
    lastLoginAt: record.lastSignInAt,
  };
  return { ok: true, session: { uid: decoded.uid, email, emailVerified: !!decoded.email_verified, profile } };
});

export const getSession = cache(async (): Promise<SessionUser | null> => {
  const c = await checkSession();
  return c.ok ? c.session : null;
});

/** For admin pages: staff with the permission. Signed out → sign-in; signed in without the permission → overview. */
export async function requireStaffPage(perm: Permission = "dashboard.view", next = "/admin") {
  const c = await checkSession();
  if (!c.ok) {
    if (c.outcome === "signed_out") redirect(`/login?next=${encodeURIComponent(next)}`);
    if (c.outcome === "error") redirect(`/access-denied?r=error&next=${encodeURIComponent(next)}`);
    redirect(`/access-denied?r=${c.outcome}`);
  }
  if (!can(c.session.profile.role, perm)) redirect("/admin?denied=1");
  return c.session;
}

/** For server actions and route handlers. Throws ActionError instead of redirecting. */
export async function assertUser(): Promise<SessionUser> {
  const s = await getSession();
  if (!s) throw new ActionError("Please sign in again.", "unauthenticated");
  return s;
}

export async function assertPerm(perm: Permission): Promise<SessionUser> {
  const s = await assertUser();
  if (!can(s.profile.role, perm)) throw new ActionError("Your role does not allow this action.", "forbidden");
  return s;
}

export function hasPerm(s: SessionUser | null, perm: Permission) {
  return !!s && can(s.profile.role as Role, perm);
}

/** Same-origin check for JSON route handlers (server actions already enforce this). */
export async function assertSameOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!origin || !host) throw new ActionError("Bad request origin.", "forbidden");
  try {
    if (new URL(origin).host !== host) throw new Error();
  } catch {
    throw new ActionError("Bad request origin.", "forbidden");
  }
}

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}
