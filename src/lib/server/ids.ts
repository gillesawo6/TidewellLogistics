import "server-only";
import crypto from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";

/** Sequential, human-friendly reference from a Firestore counter, e.g. QT-2026-000042. */
export async function nextReference(counter: "quotes" | "shipments", prefix: string) {
  const db = adminDb();
  const year = new Date().getUTCFullYear();
  const ref = db.collection("counters").doc(`${counter}-${year}`);
  const n = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const next = (snap.exists ? (snap.data()!.value as number) : 0) + 1;
    tx.set(ref, { value: next, updatedAt: new Date().toISOString() });
    return next;
  });
  return `${prefix}-${year}-${String(n).padStart(6, "0")}`;
}

/** Luhn-style check digit so mistyped tracking numbers fail fast. */
function checkDigit(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return String((10 - (sum % 10)) % 10);
}

/** Random (non-sequential, so it can't be enumerated) tracking number: TW + 10 digits + check digit. */
export async function newTrackingNumber() {
  const db = adminDb();
  for (let i = 0; i < 5; i++) {
    const body = Array.from({ length: 10 }, () => crypto.randomInt(0, 10)).join("");
    const tn = `TW${body}${checkDigit(body)}`;
    const clash = await db.collection("shipments").where("trackingNumber", "==", tn).limit(1).get();
    if (clash.empty) return tn;
  }
  throw new Error("Could not allocate a tracking number");
}

export function isValidTrackingFormat(tn: string) {
  const m = /^TW(\d{10})(\d)$/.exec(tn);
  return !!m && checkDigit(m[1]) === m[2];
}

export const token = (bytes = 24) => crypto.randomBytes(bytes).toString("base64url");
export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
