import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb, isFirebaseConfigured } from "@/lib/firebase/admin";
import { ActionError, assertSameOrigin, SESSION_COOKIE, SESSION_DAYS, getSession } from "@/lib/server/auth";
import { limitByIp } from "@/lib/server/rate-limit";
import { handleError } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { authzRef, getAuthorizedUser } from "@/lib/server/staff";
import { evaluateAccess, normalizeEmail, publicOutcome } from "@/lib/staff-access";

const body = z.object({ idToken: z.string().min(20) });

/** Refusals say only what applies to this person's own account, never who else is listed or why. */
const deny = (outcome: "not_authorized" | "disabled") =>
  NextResponse.json(
    { code: outcome, error: outcome === "disabled" ? "Access for this account has been disabled." : "This account has not been granted access to the administration portal." },
    { status: 403 },
  );
const failed = () => NextResponse.json({ code: "error", error: "We couldn't confirm your access. Try again." }, { status: 503 });

/** Token problems the person can fix by signing in again. Anything else is the server's fault, not theirs. */
const SIGN_IN_AGAIN = new Set(["auth/id-token-expired", "auth/id-token-revoked", "auth/invalid-id-token", "auth/argument-error", "auth/session-cookie-revoked"]);

/**
 * The last step of signing in, for the server-rendered admin. The browser has already signed in with Firebase
 * and confirmed its own `authorized_users/{uid}` record through the Firestore SDK (components/auth). This route
 * (the site's existing session endpoint) never trusts that: it verifies the ID token, reads the record again
 * with the Admin SDK and only then sets the httpOnly session cookie the admin pages and actions check. The
 * admin reads its data with the Admin SDK, which Security Rules don't cover, so this server check is what
 * protects it.
 */
export async function POST(req: Request) {
  try {
    await assertSameOrigin();
    await limitByIp("session", 20, 60_000);
    const b = body.parse(await req.json());
    if (!isFirebaseConfigured()) {
      // Without the Admin SDK key the server can't verify anyone. Say so, rather than blaming the person's sign-in.
      console.error("[session] Firebase Admin credentials are missing: set FIREBASE_SERVICE_ACCOUNT_BASE64 (or FIREBASE_SERVICE_ACCOUNT_PATH locally). See README, section 2.");
      return NextResponse.json({ code: "server_not_configured", error: "The server isn't set up to finish sign-in." }, { status: 503 });
    }
    let decoded;
    try {
      decoded = await adminAuth().verifyIdToken(b.idToken, true);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "auth/user-disabled") return deny("disabled");
      if (!code || !SIGN_IN_AGAIN.has(code)) {
        // e.g. a service account from another project ("incorrect aud claim"): a setup problem, logged for the owner.
        console.error("[session] ID token check failed", code ?? "", (e as Error).message);
        return failed();
      }
      return NextResponse.json({ code: "expired", error: "Your sign-in expired. Please sign in again." }, { status: 401 });
    }
    if (Date.now() / 1000 - decoded.auth_time > 5 * 60) throw new ActionError("Please sign in again.", "unauthenticated");
    const provider = decoded.firebase?.sign_in_provider;

    let record;
    try {
      record = await getAuthorizedUser(decoded.uid);
    } catch (e) {
      console.error("[session] authorization lookup failed", e);
      return failed(); // never treated as access
    }
    const d = evaluateAccess(record, { email: decoded.email, provider });
    if (!d.ok || !record) {
      // Firebase sign-in already happened in the browser: end it everywhere and leave a trace for the owner.
      await adminAuth().revokeRefreshTokens(decoded.uid).catch(() => {});
      await audit(null, "auth.denied", { kind: "user", id: decoded.uid }, { email: normalizeEmail(decoded.email ?? ""), provider, reason: d.ok ? "not_authorized" : d.reason });
      return deny(d.ok ? "not_authorized" : publicOutcome(d.reason));
    }

    await authzRef(decoded.uid).update({ lastSignInAt: FieldValue.serverTimestamp() });
    await adminDb().collection("users").doc(decoded.uid).set(
      { uid: decoded.uid, email: normalizeEmail(record.email), name: record.displayName, role: d.role, status: "active", lastLoginAt: new Date().toISOString() },
      { merge: true },
    );

    const expiresIn = SESSION_DAYS * 24 * 60 * 60 * 1000;
    const cookie = await adminAuth().createSessionCookie(b.idToken, { expiresIn });
    (await cookies()).set(SESSION_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: expiresIn / 1000 });
    await audit(null, "auth.signin", { kind: "user", id: decoded.uid }, { email: normalizeEmail(record.email), role: d.role, provider });
    return NextResponse.json({ ok: true, role: d.role, home: "/admin" });
  } catch (e) {
    return handleError(e);
  }
}

/** Signs out: clears the cookie and revokes refresh tokens so other sessions end too. Safe to call when not signed in. */
export async function DELETE() {
  try {
    await assertSameOrigin();
    const s = await getSession();
    if (s) await adminAuth().revokeRefreshTokens(s.uid).catch(() => {});
    (await cookies()).delete(SESSION_COOKIE);
    return NextResponse.json({ ok: true });
  } catch (e) {
    (await cookies()).delete(SESSION_COOKIE);
    return handleError(e);
  }
}
