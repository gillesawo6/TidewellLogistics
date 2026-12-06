import { NextResponse } from "next/server";
import { z } from "zod";
import { adminAuth } from "@/lib/firebase/admin";
import { assertSameOrigin } from "@/lib/server/auth";
import { limitByIp } from "@/lib/server/rate-limit";
import { handleError } from "@/lib/server/http";
import { enqueueEmail, siteUrl } from "@/lib/email/queue";
import { findAuthorizedByEmail } from "@/lib/server/staff";

/** Always answers the same way, so the form can't be used to discover which emails belong to staff. */
export async function POST(req: Request) {
  try {
    await assertSameOrigin();
    await limitByIp("reset", 5, 15 * 60_000);
    const { email } = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address") }).parse(await req.json());
    try {
      // Only staff allowed to use a password get a link. Everyone gets the same answer.
      const [record] = await findAuthorizedByEmail(email);
      if (!record || record.status !== "active" || !record.allowedProviders?.includes("password")) return NextResponse.json({ ok: true });
      const link = await adminAuth().generatePasswordResetLink(email, { url: `${siteUrl()}/login?reset=1` });
      const bucket = Math.floor(Date.now() / (10 * 60_000)); // at most one reset email per address per 10 minutes
      await enqueueEmail({ key: `reset:${email}:${bucket}`, template: "password_reset", to: email, data: { link } });
    } catch (e) {
      if ((e as { code?: string }).code !== "auth/user-not-found" && (e as { code?: string }).code !== "auth/email-not-found") console.error("[reset]", e);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
