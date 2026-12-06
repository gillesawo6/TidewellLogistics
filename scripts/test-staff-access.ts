/**
 * Checks the authorization decision (src/lib/staff-access.ts) against every case the sign-in flow,
 * the server and the admin rely on. Run: node scripts/test-staff-access.ts
 */
import assert from "node:assert/strict";
import { evaluateAccess, publicOutcome, type AuthorizedUser, type DenyReason } from "../src/lib/staff-access.ts";

const base: Partial<AuthorizedUser> = { email: "ops@tidewell.example", displayName: "Ops", role: "admin", status: "active", allowedProviders: ["password", "google.com"] };
const who = (provider: string | null, email = "ops@tidewell.example") => ({ email, provider });
let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok  ", name); };

t("authorized via password", () => assert.deepEqual(evaluateAccess(base, who("password")), { ok: true, role: "admin" }));
t("authorized via Google", () => assert.deepEqual(evaluateAccess(base, who("google.com")), { ok: true, role: "admin" }));
t("email compared case-insensitively", () => assert.equal(evaluateAccess(base, who("google.com", "Ops@Tidewell.Example")).ok, true));
t("missing record → not_authorized", () => assert.deepEqual(evaluateAccess(null, who("google.com")), { ok: false, reason: "not_authorized" }));
t("disabled → disabled", () => assert.deepEqual(evaluateAccess({ ...base, status: "disabled" }, who("password")), { ok: false, reason: "disabled" }));
t("revoked → disabled outcome", () => assert.equal(publicOutcome((evaluateAccess({ ...base, status: "revoked" }, who("password")) as { reason: DenyReason }).reason), "disabled"));
t("unknown status → not_authorized", () => assert.equal((evaluateAccess({ ...base, status: "pending" as never }, who("password")) as { reason: string }).reason, "not_authorized"));
t("invalid role → denied", () => assert.deepEqual(evaluateAccess({ ...base, role: "owner" as never }, who("password")), { ok: false, reason: "invalid_role" }));
t("customer role → denied", () => assert.equal(evaluateAccess({ ...base, role: "customer" as never }, who("password")).ok, false));
t("provider not allowed → denied", () => assert.deepEqual(evaluateAccess({ ...base, allowedProviders: ["google.com"] }, who("password")), { ok: false, reason: "provider_not_allowed" }));
t("unknown provider (phone) → denied", () => assert.equal(evaluateAccess(base, who("phone")).ok, false));
t("no provider → denied", () => assert.equal(evaluateAccess(base, who(null)).ok, false));
t("garbage providers ignored", () => assert.equal(evaluateAccess({ ...base, allowedProviders: ["anonymous"] as never }, who("anonymous")).ok, false));
t("email changed on the account → denied", () => assert.deepEqual(evaluateAccess(base, who("password", "other@tidewell.example")), { ok: false, reason: "email_mismatch" }));
t("no email on token → denied", () => assert.equal(evaluateAccess(base, { email: null, provider: "password" }).ok, false));
t("public outcome hides the detail", () => assert.equal(publicOutcome("provider_not_allowed"), "not_authorized"));
console.log(`\n${n} checks passed`);
