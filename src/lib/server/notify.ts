import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import type { UserProfile } from "@/lib/domain";

/** In-portal notification for a customer (bell / recent notifications). */
export async function notifyUser(uid: string | null | undefined, n: { title: string; body: string; href?: string; key: string }) {
  if (!uid) return;
  const ref = adminDb().collection("notifications").doc(`${uid}_${n.key}`.slice(0, 1400).replace(/\//g, "_"));
  await ref.set({ uid, title: n.title, body: n.body, href: n.href ?? null, read: false, createdAt: new Date().toISOString() }, { merge: false });
}

export async function getProfile(uid: string | null | undefined): Promise<UserProfile | null> {
  if (!uid) return null;
  const s = await adminDb().collection("users").doc(uid).get();
  return s.exists ? ({ uid: s.id, ...s.data() } as UserProfile) : null;
}
