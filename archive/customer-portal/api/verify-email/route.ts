import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { ActionError, assertSameOrigin, getSession } from "@/lib/server/auth";
import { limitByIp } from "@/lib/server/rate-limit";
import { handleError } from "@/lib/server/http";
import { enqueueEmail, siteUrl } from "@/lib/email/queue";

/** Resends the verification email for the signed-in user. */
export async function POST() {
  try {
    await assertSameOrigin();
    await limitByIp("verify", 3, 10 * 60_000);
    const s = await getSession();
    if (!s) throw new ActionError("Sign in first.", "unauthenticated");
    if (s.emailVerified) return NextResponse.json({ ok: true, alreadyVerified: true });
    const link = await adminAuth().generateEmailVerificationLink(s.email, { url: `${siteUrl()}/verify-email?verified=1` });
    await enqueueEmail({ key: `user:${s.uid}:verify:${Date.now()}`, template: "verify_email", to: s.email, data: { link } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
