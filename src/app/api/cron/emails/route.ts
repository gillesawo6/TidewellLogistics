import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { processDue } from "@/lib/email/queue";
import { handleError } from "@/lib/server/http";

/** Retry worker for the email queue. Call on a schedule (e.g. every 5 minutes) with Authorization: Bearer $CRON_SECRET. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || got.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(secret))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, processed: await processDue(50) });
  } catch (e) {
    return handleError(e);
  }
}
export const GET = POST;
