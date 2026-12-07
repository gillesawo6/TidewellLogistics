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

/**
 * Reads FIREBASE_SERVICE_ACCOUNT_BASE64 as base64 or, if someone pasted the file itself, as raw JSON.
 * Quotes and line breaks from copy-paste are stripped. An unusable value is logged once and treated as
 * "not configured", so the public site falls back to its built-in content instead of failing every page.
 */
let saCache: { value: ServiceAccount | null } | null = null;
function parseEnvAccount(raw: string): ServiceAccount | null {
  const v = raw.trim().replace(/^['"]|['"]$/g, "").trim();
  let json: string;
  if (v.startsWith("{")) json = v;
  else json = Buffer.from(v.replace(/\s+/g, ""), "base64").toString("utf8");
  try {
    const sa = JSON.parse(json) as { project_id?: unknown; client_email?: unknown; private_key?: unknown };
    if (typeof sa.project_id === "string" && typeof sa.client_email === "string" && typeof sa.private_key === "string") return sa as ServiceAccount;
    console.error("[firebase-admin] FIREBASE_SERVICE_ACCOUNT_BASE64 decodes, but isn't a service account key (project_id, client_email or private_key missing). Generate one in Firebase Console → Project settings → Service accounts.");
  } catch {
    console.error("[firebase-admin] FIREBASE_SERVICE_ACCOUNT_BASE64 isn't a valid key: it should be the base64 of service-account.json (or the file's JSON). Paste it again; see README, section 2.");
  }
  return null;
}

function loadServiceAccount(): ServiceAccount | null {
  if (saCache) return saCache.value;
  const value = readServiceAccount();
  saCache = { value };
  return value;
}

function readServiceAccount(): ServiceAccount | null {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim();
  if (b64) return parseEnvAccount(b64);
  const p = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (p) {
    // Local development only (on Vercel use FIREBASE_SERVICE_ACCOUNT_BASE64). The ignore comment stops the
    // bundler from copying the whole project into the server bundle to make this dynamic path readable.
    const abs = path.resolve(/*turbopackIgnore: true*/ process.cwd(), p);
    if (fs.existsSync(abs)) return parseEnvAccount(fs.readFileSync(abs, "utf8"));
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

/**
 * firebase-admin keeps one Firestore per app for the whole process, but Next.js may load this module more
 * than once in that process (separate server chunks, and every hot reload in development). Each copy starts
 * with `db = null`, and a second settings() on the shared instance throws "Firestore has already been
 * initialized". So the configured instance is kept on globalThis, and a settings() that was already applied
 * by another copy is ignored.
 */
const shared = globalThis as typeof globalThis & { __tidewellFirestore?: Firestore };

export function adminDb(): Firestore {
  if (db) return db;
  if (shared.__tidewellFirestore) return (db = shared.__tidewellFirestore);
  const instance = getFirestore(adminApp());
  try {
    instance.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Already configured by another copy of this module in the same process.
  }
  return (db = shared.__tidewellFirestore = instance);
}

export const adminAuth = () => getAuth(adminApp());
export const adminBucket = () => getStorage(adminApp()).bucket();
