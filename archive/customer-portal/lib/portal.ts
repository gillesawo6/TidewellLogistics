import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import type { Quote, Shipment } from "@/lib/domain";
import type { SessionUser } from "./auth";

const byNewest = <T extends { createdAt: string }>(a: T, b: T) => b.createdAt.localeCompare(a.createdAt);

export async function myQuotes(uid: string) {
  const snap = await adminDb().collection("quotes").where("customerUid", "==", uid).limit(300).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Quote).sort(byNewest);
}
export async function myShipments(uid: string) {
  const snap = await adminDb().collection("shipments").where("customerUid", "==", uid).limit(300).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Shipment).sort(byNewest);
}
export type Notice = { id: string; title: string; body: string; href: string | null; read: boolean; createdAt: string };
export async function myNotifications(uid: string, limit = 50) {
  const snap = await adminDb().collection("notifications").where("uid", "==", uid).limit(200).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Notice).sort(byNewest).slice(0, limit);
}

/**
 * Quotes sent as a guest with the same verified email become the customer's after sign-up.
 * Only for verified addresses, so nobody can claim someone else's requests.
 */
export async function claimGuestRecords(s: SessionUser) {
  if (!s.emailVerified || s.profile.role !== "customer") return 0;
  const db = adminDb();
  const snap = await db.collection("quotes").where("contact.email", "==", s.email).where("customerUid", "==", null).limit(50).get();
  if (snap.empty) return 0;
  const batch = db.batch();
  for (const d of snap.docs) {
    batch.update(d.ref, { customerUid: s.uid });
    const sid = d.get("shipmentId");
    if (sid) batch.update(db.collection("shipments").doc(sid), { customerUid: s.uid });
  }
  await batch.commit();
  return snap.size;
}
