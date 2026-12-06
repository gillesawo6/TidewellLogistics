import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { AUTHZ_COLLECTION, type AuthorizedUser } from "@/lib/staff-access";

export const authzRef = (uid: string) => adminDb().collection(AUTHZ_COLLECTION).doc(uid);

const iso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : typeof v === "string" ? v : "");

/** Reads a record and turns Firestore Timestamps into ISO strings for the app. */
export function toAuthorizedUser(data: FirebaseFirestore.DocumentData | undefined): AuthorizedUser | null {
  if (!data) return null;
  return { ...(data as AuthorizedUser), createdAt: iso(data.createdAt), updatedAt: iso(data.updatedAt), lastSignInAt: data.lastSignInAt ? iso(data.lastSignInAt) : undefined };
}

export async function getAuthorizedUser(uid: string | null | undefined): Promise<AuthorizedUser | null> {
  if (!uid) return null;
  const snap = await authzRef(uid).get();
  return snap.exists ? toAuthorizedUser(snap.data()) : null;
}
