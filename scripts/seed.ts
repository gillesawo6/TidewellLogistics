/**
 * One-off setup against the Firebase project in .env.local.
 *
 *   npm run db:seed                         checks credentials, copies the starting services,
 *                                           legal drafts and site settings into Firestore
 *                                           (only where nothing exists yet, so it never
 *                                           overwrites what staff have edited)
 *   (the first staff owner is added by hand in the Firebase Console: README, "Staff sign-in and access")
 *
 * Firestore needs no migrations: collections appear on first write.
 */
import fs from "node:fs";
import path from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { DEFAULT_LEGAL, DEFAULT_SERVICES, DEFAULT_SETTINGS } from "../src/lib/defaults.ts";

process.loadEnvFile?.(".env.local");

function serviceAccount() {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim();
  if (b64) return JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  const p = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (p && fs.existsSync(path.resolve(p))) return JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
  console.error("No Firebase service account. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_BASE64 in .env.local.");
  process.exit(1);
}

const sa = serviceAccount();
if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && sa.project_id !== process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
  console.error(`Service account is for "${sa.project_id}" but NEXT_PUBLIC_FIREBASE_PROJECT_ID is "${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}".`);
  process.exit(1);
}
const app = initializeApp({ credential: cert(sa), projectId: sa.project_id });
const db = getFirestore(app);
const now = new Date().toISOString();

let wrote = 0;
const services = await db.collection("services").limit(1).get();
if (services.empty) {
  const batch = db.batch();
  DEFAULT_SERVICES.forEach(({ slug, ...rest }) => batch.set(db.collection("services").doc(slug), { ...rest, updatedAt: now }));
  await batch.commit();
  wrote += DEFAULT_SERVICES.length;
  console.log(`services: added ${DEFAULT_SERVICES.length}`);
} else console.log("services: already present, left alone");

for (const l of DEFAULT_LEGAL) {
  const ref = db.collection("legal").doc(l.slug);
  if ((await ref.get()).exists) continue;
  const { slug: _slug, ...rest } = l;
  await ref.set({ ...rest, updatedAt: now });
  wrote++;
  console.log(`legal/${l.slug}: added draft`);
}

const settings = db.collection("content").doc("settings");
if (!(await settings.get()).exists) {
  await settings.set({ ...DEFAULT_SETTINGS, updatedAt: now });
  wrote++;
  console.log("settings: added defaults (edit them in Admin → Content)");
}

if (process.argv.includes("--admin")) {
  // Staff access is the authorized_users collection, keyed by Firebase UID, and the first owner is added by hand
  // in the Firebase Console (see README, "Staff sign-in and access"). This script no longer grants roles.
  console.log("--admin is retired: add the first owner in Firebase Console → Firestore → authorized_users (README, section 4, step 9).");
}

console.log(wrote ? "Done." : "Nothing to add. Firestore is reachable.");
