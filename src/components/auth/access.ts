"use client";

import { doc, getDoc } from "firebase/firestore";
import { signOut, type User } from "firebase/auth";
import { clientAuth, clientDb, firebaseWebConfigured } from "@/lib/firebase/client";
import { AUTHZ_COLLECTION, evaluateAccess, publicOutcome, type AuthorizedUser } from "@/lib/staff-access";
import type { Role } from "@/lib/rbac";

/** Every way an access check can end. "error" is never access: it offers a retry. */
export type AccessResult =
  | { kind: "authorized"; role: Role; home: string }
  | { kind: "not_authorized" }
  | { kind: "disabled" }
  | { kind: "expired" }
  | { kind: "not_configured" }
  | { kind: "error" };

/** The sign-in method behind the user's current token ("password" or "google.com"). */
export async function currentProvider(user: User) {
  const t = await user.getIdTokenResult();
  return t.signInProvider ?? null;
}

/**
 * Steps 2–5 in the browser: read `authorized_users/{uid}` with the Firestore SDK (rules allow a signed-in
 * person to read only their own record) and decide with the shared rule. A failed read is "error", not access.
 */
export async function checkOwnRecord(user: User): Promise<AccessResult> {
  try {
    const [snap, provider] = await Promise.all([getDoc(doc(clientDb, AUTHZ_COLLECTION, user.uid)), currentProvider(user)]);
    const d = evaluateAccess(snap.exists() ? (snap.data() as Partial<AuthorizedUser>) : null, { email: user.email, provider });
    if (!d.ok) return { kind: publicOutcome(d.reason) };
    return { kind: "authorized", role: d.role, home: "/admin" };
  } catch {
    return { kind: "error" };
  }
}

/**
 * Step 6: the server-rendered admin needs its own session. The site's existing session endpoint verifies the
 * token and re-reads the record with the Admin SDK before setting the cookie, so a tampered browser gains nothing.
 */
export async function openServerSession(user: User): Promise<AccessResult> {
  try {
    const idToken = await user.getIdToken();
    const r = await fetch("/api/auth/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }) });
    const j = (await r.json().catch(() => ({}))) as { home?: string; role?: Role; code?: string };
    if (r.ok) return { kind: "authorized", role: j.role as Role, home: j.home ?? "/admin" };
    if (r.status === 403) return { kind: j.code === "disabled" ? "disabled" : "not_authorized" };
    if (r.status === 401) return { kind: "expired" };
    if (j.code === "server_not_configured") return { kind: "not_configured" };
    return { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}

/** The whole check after a successful Firebase sign-in: own record first, then the server session. */
export async function verifyAccess(user: User): Promise<AccessResult> {
  const own = await checkOwnRecord(user);
  if (own.kind !== "authorized") return own;
  return openServerSession(user);
}

/** Ends both the server session and the Firebase session in this browser. */
export async function signOutEverywhere() {
  await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
  if (firebaseWebConfigured) await signOut(clientAuth).catch(() => {});
}

/** Only same-site paths are followed after sign-in. */
export const safeNext = (next: string | null | undefined, fallback = "/admin") => (next && next.startsWith("/") && !next.startsWith("//") ? next : fallback);
