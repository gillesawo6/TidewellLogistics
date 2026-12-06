import "server-only";
import fs from "node:fs";
import path from "node:path";
import { cert, getApps, initializeApp, type App, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

/**
 * Firebase Admin is the only path to the database for this app.
 * Firestore and Storage security rules deny direct client access (see firestore.rules),
 * so every read and write goes through server code that checks the caller's role first.
 */

export class FirebaseNotConfiguredError extends Error {
  constructor() {
    super(
      "Firebase Admin credentials are missing. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_BASE64 in .env.local (see README).",
    );
    this.name = "FirebaseNotConfiguredError";
  }
}

function loadServiceAccount(): ServiceAccount | null {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim();
  if (b64) return JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  const p = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (p) {
    // Local development only (on Vercel use FIREBASE_SERVICE_ACCOUNT_BASE64). The ignore comment stops the
    // bundler from copying the whole project into the server bundle to make this dynamic path readable.
    const abs = path.resolve(/*turbopackIgnore: true*/ process.cwd(), p);
    if (fs.existsSync(abs)) return JSON.parse(fs.readFileSync(abs, "utf8"));
  }
  return null;
}

let app: App | null = null;
let db: Firestore | null = null;

export function isFirebaseConfigured() {
  return Boolean(process.env.FIRESTORE_EMULATOR_HOST || loadServiceAccount());
}

function adminApp(): App {
  if (app) return app;
  const existing = getApps()[0];
  if (existing) return (app = existing);
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return (app = initializeApp({ projectId, storageBucket }));
  }
  const sa = loadServiceAccount();
  if (!sa) throw new FirebaseNotConfiguredError();
  return (app = initializeApp({ credential: cert(sa), projectId, storageBucket }));
}

export function adminDb(): Firestore {
  if (db) return db;
  db = getFirestore(adminApp());
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}

export const adminAuth = () => getAuth(adminApp());
export const adminBucket = () => getStorage(adminApp()).bucket();
