import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { contactMessageSchema } from "@/lib/validation";
import { assertSameOrigin, getSession } from "@/lib/server/auth";
import { limitByIp } from "@/lib/server/rate-limit";
import { handleError } from "@/lib/server/http";
import { enqueueEmail, notifyAdmins } from "@/lib/email/queue";

const CATEGORY: Record<string, string> = { quote: "Quotes and pricing", tracking: "A shipment in progress", customs: "Customs and documents", account: "My account", partnership: "Partnerships", other: "Something else" };

export async function POST(req: Request) {
  try {
    await assertSameOrigin();
    await limitByIp("contact", 5, 10 * 60_000);
    const m = contactMessageSchema.parse(await req.json());
    if (m.website) return NextResponse.json({ ok: true });
    const session = await getSession();
    const ref = await adminDb().collection("messages").add({ ...m, website: undefined, category: m.category, uid: session?.uid ?? null, status: "new", createdAt: new Date().toISOString() });
    const data = { name: m.name, email: m.email, phone: m.phone, category: CATEGORY[m.category], message: m.message };
    await enqueueEmail({ key: `contact:${ref.id}:ack`, template: "contact_received", to: m.email, data, related: { kind: "message", id: ref.id } });
    await notifyAdmins(`contact:${ref.id}:admin`, "admin_contact", data, { kind: "message", id: ref.id });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
