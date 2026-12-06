/**
 * Tests firestore.rules in the local Firestore emulator. Nothing touches the real project: the project ID
 * starts with "demo-", which the emulator keeps offline.
 * Run: npm run test:rules   (needs Java 21+ for the emulator)
 */
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, setLogLevel, Timestamp, updateDoc } from "firebase/firestore";

setLogLevel("silent"); // the denied writes below are expected; the SDK would log each one

const C = "authorized_users";
const OWNER = { uid: "owner-uid", email: "owner@tidewell.example" };
const STAFF = { uid: "staff-uid", email: "ops@tidewell.example" };
const OFF = { uid: "off-uid", email: "former@tidewell.example" };
const STRANGER = { uid: "stranger-uid", email: "someone@gmail.example" };

const record = (email: string, role: string, extra: Record<string, unknown> = {}) => ({
  email, displayName: email.split("@")[0], role, status: "active", allowedProviders: ["password", "google.com"],
  createdAt: Timestamp.now(), updatedAt: Timestamp.now(), createdBy: OWNER.email, updatedBy: OWNER.email, ...extra,
});

const env: RulesTestEnvironment = await initializeTestEnvironment({
  projectId: "demo-tidewell",
  firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});

/** A signed-in browser: Firebase puts the email and the sign-in method in the ID token. */
const as = (u: { uid: string; email: string }, provider = "password", email = u.email) =>
  env.authenticatedContext(u.uid, { email, firebase: { sign_in_provider: provider } } as never).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const newRecord = (extra: Record<string, unknown> = {}) => ({
  email: "new@tidewell.example", displayName: "New", role: "support", status: "active", allowedProviders: ["password"],
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: OWNER.email, updatedBy: OWNER.email, ...extra,
});

let n = 0;
let failed = 0;
async function t(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    n++;
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    console.log("FAIL", name, "\n     ", (e as Error).message.split("\n")[0]);
  }
}

async function reset() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, C, OWNER.uid), record(OWNER.email, "super_admin"));
    await setDoc(doc(db, C, STAFF.uid), record(STAFF.email, "admin", { allowedProviders: ["password"] }));
    await setDoc(doc(db, C, OFF.uid), record(OFF.email, "super_admin", { status: "revoked" }));
    await setDoc(doc(db, "quotes", "q1"), { ref: "QT-2026-000001" });
  });
}

await reset();

// Reading your own record (the "Verifying your access" lookup)
await t("signed out: can't read any record", () => assertFails(getDoc(doc(anon(), C, STAFF.uid))));
await t("staff reads own record", () => assertSucceeds(getDoc(doc(as(STAFF), C, STAFF.uid))));
await t("revoked person still reads own record (to explain the refusal)", () => assertSucceeds(getDoc(doc(as(OFF), C, OFF.uid))));
await t("account with no record reads its own (missing) record", () => assertSucceeds(getDoc(doc(as(STRANGER, "google.com"), C, STRANGER.uid))));
await t("staff can't read someone else's record", () => assertFails(getDoc(doc(as(STAFF), C, OWNER.uid))));
await t("stranger can't read someone else's record", () => assertFails(getDoc(doc(as(STRANGER), C, STAFF.uid))));

// Listing (Admin → Staff access)
const list = (db: ReturnType<typeof anon>) => getDocs(query(collection(db, C), orderBy("email")));
await t("owner lists the staff list", () => assertSucceeds(list(as(OWNER))));
await t("owner via Google lists it too", () => assertSucceeds(list(as(OWNER, "google.com"))));
await t("staff can't list", () => assertFails(list(as(STAFF))));
await t("stranger can't list", () => assertFails(list(as(STRANGER))));
await t("revoked owner can't list", () => assertFails(list(as(OFF))));
await t("owner with a method not allowed (phone) can't list", () => assertFails(list(as(OWNER, "phone"))));
await t("owner's UID with a different email can't list", () => assertFails(list(as(OWNER, "password", "attacker@tidewell.example"))));
await t("owner email in other letter case still matches", () => assertSucceeds(list(as(OWNER, "password", "Owner@Tidewell.Example"))));

// Nobody creates or edits their own record
await t("stranger can't create own record", () => assertFails(setDoc(doc(as(STRANGER), C, STRANGER.uid), newRecord({ email: STRANGER.email, role: "super_admin" }))));
await t("staff can't raise own role", () => assertFails(updateDoc(doc(as(STAFF), C, STAFF.uid), { role: "super_admin", updatedAt: serverTimestamp(), updatedBy: STAFF.email })));
await t("revoked person can't reactivate self", () => assertFails(updateDoc(doc(as(OFF), C, OFF.uid), { status: "active", updatedAt: serverTimestamp(), updatedBy: OFF.email })));
await t("owner can't edit own record", () => assertFails(updateDoc(doc(as(OWNER), C, OWNER.uid), { displayName: "Me", updatedAt: serverTimestamp(), updatedBy: OWNER.email })));
await t("staff can't add someone", () => assertFails(setDoc(doc(as(STAFF), C, "new-uid"), newRecord({ createdBy: STAFF.email, updatedBy: STAFF.email }))));
await t("staff can't delete someone", () => assertFails(deleteDoc(doc(as(STAFF), C, OWNER.uid))));

// The owner manages the list (the exact writes StaffAccessManager makes)
await t("owner adds a valid record", () => assertSucceeds(setDoc(doc(as(OWNER), C, "new-uid"), newRecord())));
await reset();
await t("owner can't add an extra field", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), newRecord({ isAdmin: true }))));
await t("owner can't add an unknown role", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), newRecord({ role: "customer" }))));
await t("owner can't add an uppercase email", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), newRecord({ email: "New@Tidewell.example" }))));
await t("owner can't add an unknown sign-in method", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), newRecord({ allowedProviders: ["phone"] }))));
await t("owner can't add with no sign-in method", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), newRecord({ allowedProviders: [] }))));
await t("owner can't add an unknown status", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), newRecord({ status: "pending" }))));
await t("owner can't back-date createdAt", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), newRecord({ createdAt: Timestamp.fromMillis(0) }))));
await t("owner can't write someone else as author", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), newRecord({ createdBy: "x@tidewell.example", updatedBy: "x@tidewell.example" }))));
await t("owner can't add a record with missing fields", () => assertFails(setDoc(doc(as(OWNER), C, "new-uid"), { email: "new@tidewell.example", role: "support", status: "active" })));
await t("owner changes role, status and methods", () =>
  assertSucceeds(updateDoc(doc(as(OWNER), C, STAFF.uid), { role: "support", status: "disabled", allowedProviders: ["google.com"], updatedAt: serverTimestamp(), updatedBy: OWNER.email })));
await t("owner can't change someone's email", () => assertFails(updateDoc(doc(as(OWNER), C, STAFF.uid), { email: "x@tidewell.example", updatedAt: serverTimestamp(), updatedBy: OWNER.email })));
await t("owner can't rewrite createdBy", () => assertFails(updateDoc(doc(as(OWNER), C, STAFF.uid), { createdBy: "x@tidewell.example", updatedAt: serverTimestamp(), updatedBy: OWNER.email })));
await t("owner can't fake lastSignInAt", () => assertFails(updateDoc(doc(as(OWNER), C, STAFF.uid), { lastSignInAt: Timestamp.now(), updatedAt: serverTimestamp(), updatedBy: OWNER.email })));
await t("owner update without fresh updatedAt is refused", () => assertFails(updateDoc(doc(as(OWNER), C, STAFF.uid), { role: "finance" })));
await t("revoked owner can't change anyone", () => assertFails(updateDoc(doc(as(OFF), C, STAFF.uid), { role: "support", updatedAt: serverTimestamp(), updatedBy: OFF.email })));
await t("owner deletes someone else", () => assertSucceeds(deleteDoc(doc(as(OWNER), C, STAFF.uid))));
await t("owner can't delete own record", () => assertFails(deleteDoc(doc(as(OWNER), C, OWNER.uid))));

// Everything else is server-only
await t("owner can't read quotes from the browser", () => assertFails(getDoc(doc(as(OWNER), "quotes", "q1"))));
await t("staff can't write settings from the browser", () => assertFails(setDoc(doc(as(STAFF), "settings", "site"), { name: "x" })));
await t("signed out can't read quotes", () => assertFails(getDoc(doc(anon(), "quotes", "q1"))));

await env.cleanup();
console.log(`\n${n} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
