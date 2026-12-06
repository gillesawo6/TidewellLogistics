import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";

/**
 * Delivery status from Resend (Svix-signed). Verifies the signature and timestamp before
 * touching the database, then marks the matching email delivered / bounced.
 */
export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  const id = req.headers.get("svix-id");
  const ts = req.headers.get("svix-timestamp");
  const sigs = req.headers.get("svix-signature");
  const body = await req.text();
  if (!id || !ts || !sigs) return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return NextResponse.json({ error: "Stale" }, { status: 400 });
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = crypto.createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest();
  const ok = sigs.split(" ").some((s) => {
    const b = Buffer.from(s.split(",")[1] ?? "", "base64");
    return b.length === expected.length && crypto.timingSafeEqual(b, expected);
  });
  if (!ok) return NextResponse.json({ error: "Bad signature" }, { status: 401 });

  const evt = JSON.parse(body) as { type: string; data?: { email_id?: string } };
  const map: Record<string, string> = { "email.delivered": "delivered", "email.bounced": "bounced", "email.complained": "bounced" };
  const status = map[evt.type];
  if (status && evt.data?.email_id) {
    const snap = await adminDb().collection("emails").where("providerId", "==", evt.data.email_id).limit(1).get();
    if (!snap.empty) await snap.docs[0].ref.update({ status, providerEvent: evt.type, providerEventAt: new Date().toISOString() });
  }
  return NextResponse.json({ ok: true });
}
