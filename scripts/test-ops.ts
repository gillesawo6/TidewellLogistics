/**
 * Checks the operational rules the admin relies on: status transitions, status groups, attention flags and the
 * shared filters used by both the shipment directory and the operations map. Run: node scripts/test-ops.ts
 */
import assert from "node:assert/strict";
import { SHIPMENT_STATUSES, SHIPMENT_TRANSITIONS, canMoveTo, nextStatuses, statusGroup, isOpenStatus, type Shipment } from "../src/lib/domain.ts";
import { applyFilters, filtersToQuery, toRow } from "../src/lib/ops-shared.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok  ", name); };
const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 864e5).toISOString();
const day = (daysFromNow: number) => new Date(Date.now() + daysFromNow * 864e5).toISOString().slice(0, 10);

/* ── Transitions ── */
t("every status has a transition list", () => SHIPMENT_STATUSES.forEach((s) => assert.ok(Array.isArray(SHIPMENT_TRANSITIONS[s]), s)));
t("transitions only name real statuses", () => Object.values(SHIPMENT_TRANSITIONS).flat().forEach((s) => assert.ok(SHIPMENT_STATUSES.includes(s), s)));
t("normal forward path is allowed", () => {
  const path = ["created", "awaiting_pickup", "picked_up", "processing", "in_transit", "customs", "out_for_delivery", "delivered"] as const;
  for (let i = 1; i < path.length; i++) assert.ok(canMoveTo(path[i - 1], path[i]), `${path[i - 1]} → ${path[i]}`);
});
t("cannot jump from created straight to delivered", () => assert.equal(canMoveTo("created", "delivered"), false));
t("cannot go back to created", () => SHIPMENT_STATUSES.forEach((s) => s !== "created" && assert.equal(canMoveTo(s, "created"), false, s)));
t("delivered only accepts an exception (or a repeat)", () => assert.deepEqual(nextStatuses("delivered"), ["delivered", "exception"]));
t("cancelled is closed", () => { assert.deepEqual(nextStatuses("cancelled"), []); SHIPMENT_STATUSES.forEach((s) => assert.equal(canMoveTo("cancelled", s), false)); });
t("cannot cancel once in transit", () => ["in_transit", "customs", "out_for_delivery", "delivered"].forEach((s) => assert.equal(canMoveTo(s as never, "cancelled"), false, s)));
t("exception and hold lead back into the flow", () => { assert.ok(canMoveTo("exception", "in_transit")); assert.ok(canMoveTo("on_hold", "processing")); });
t("repeating the current status is allowed (a second scan)", () => assert.ok(canMoveTo("in_transit", "in_transit")));
t("every open status can raise an exception", () => SHIPMENT_STATUSES.filter(isOpenStatus).forEach((s) => assert.ok(canMoveTo(s, "exception"), s)));

/* ── Groups ── */
t("every status belongs to exactly one group", () => SHIPMENT_STATUSES.forEach((s) => assert.ok(statusGroup(s), s)));
t("groups: dispatch, transit, delayed", () => {
  assert.equal(statusGroup("awaiting_pickup"), "awaiting_dispatch");
  assert.equal(statusGroup("customs"), "in_transit");
  assert.equal(statusGroup("exception"), "delayed");
});

/* ── Rows and attention flags ── */
const base: Partial<Shipment> = {
  reference: "SH-2026-000001", trackingNumber: "TW12345678903", status: "in_transit", mode: "sea", customerName: "Acme Ltd", customerEmail: "ops@acme.example",
  origin: { city: "Birmingham", countryCode: "GB", countryName: "United Kingdom", lat: 52.48, lng: -1.89 },
  destination: { city: "Lagos", countryCode: "NG", countryName: "Nigeria", lat: 6.45, lng: 3.39 },
  deliveryAddress: "Somewhere", estimatedDelivery: day(10), createdAt: iso(5), updatedAt: iso(1), lastEventAt: iso(1),
};
t("fresh in-transit shipment needs no attention", () => { const r = toRow("a", base); assert.equal(r.stale, false); assert.equal(r.overdue, false); assert.equal(r.attention, false); assert.deepEqual(r.incomplete, []); });
t("no update for 4 days is stale", () => assert.equal(toRow("a", { ...base, lastEventAt: iso(4) }).stale, true));
t("delivered shipments are never stale or overdue", () => { const r = toRow("a", { ...base, status: "delivered", lastEventAt: iso(30), estimatedDelivery: day(-20) }); assert.equal(r.stale, false); assert.equal(r.overdue, false); });
t("past ETA is overdue", () => assert.equal(toRow("a", { ...base, estimatedDelivery: day(-1) }).overdue, true));
t("exception and on hold need attention", () => { assert.ok(toRow("a", { ...base, status: "exception" }).attention); assert.ok(toRow("a", { ...base, status: "on_hold" }).attention); });
t("missing coordinates and ETA are reported as incomplete", () => {
  const r = toRow("a", { ...base, estimatedDelivery: null, destination: { ...base.destination!, lat: null, lng: null } });
  assert.deepEqual(r.incomplete, ["estimated delivery", "map location"]);
});
t("old records without lastEventAt fall back to updatedAt", () => { const u = iso(2); assert.equal(toRow("a", { ...base, lastEventAt: undefined, updatedAt: u }).lastEventAt, u); });

/* ── Filters shared by the directory and the map ── */
const rows = [
  toRow("1", base),
  toRow("2", { ...base, trackingNumber: "TW99999999990", status: "delivered", mode: "air", customerName: "Bee Co", destination: { city: "Accra", countryCode: "GH", countryName: "Ghana", lat: 5.6, lng: -0.19 } }),
  toRow("3", { ...base, trackingNumber: "TW55555555550", status: "exception", customerName: "Cat plc" }),
  toRow("4", { ...base, trackingNumber: "TW44444444440", status: "cancelled", customerName: "Dog Ltd" }),
];
const ids = (f: Parameters<typeof applyFilters>[1]) => applyFilters(rows, f).map((r) => r.id);
t("no filter returns everything", () => assert.deepEqual(ids({}), ["1", "2", "3", "4"]));
t("open excludes delivered and cancelled", () => assert.deepEqual(ids({ status: "open" }), ["1", "3"]));
t("group filter", () => assert.deepEqual(ids({ status: "delayed" }), ["3"]));
t("exact status filter", () => assert.deepEqual(ids({ status: "delivered" }), ["2"]));
t("attention filter", () => assert.deepEqual(ids({ status: "attention" }), ["3"]));
t("mode filter", () => assert.deepEqual(ids({ mode: "air" }), ["2"]));
t("destination country filter", () => assert.deepEqual(ids({ dc: "GH" }), ["2"]));
t("search ignores case and spaces", () => assert.deepEqual(ids({ q: "bee co" }), ["2"]));
t("search by tracking number", () => assert.deepEqual(ids({ q: "tw5555" }), ["3"]));
t("filters combine", () => assert.deepEqual(ids({ status: "open", q: "cat" }), ["3"]));
t("filters round-trip to a query string", () => assert.equal(filtersToQuery({ status: "open", q: "acme", mode: undefined }, { focus: "x" }), "?status=open&q=acme&focus=x"));

console.log(`\n${n} checks passed`);

/* ── Code 128 barcode (tracking dossier) ── */
import { CODE128_PATTERNS, code128Modules, code128Values } from "../src/lib/barcode.ts";
t("code 128 table: 107 symbols, all unique", () => { assert.equal(CODE128_PATTERNS.length, 107); assert.equal(new Set(CODE128_PATTERNS).size, 107); });
t("code 128 table: every symbol is 11 modules (stop 13)", () => CODE128_PATTERNS.forEach((p, i) => assert.equal([...p].reduce((a, c) => a + Number(c), 0), i === 106 ? 13 : 11, `symbol ${i}`)));
t("code 128 table: symbols start with a bar and widths are 1–4", () => CODE128_PATTERNS.forEach((p) => assert.match(p, /^[1-4]+$/)));
// Worked by hand: 104 + 48·1 + 42·2 + 42·3 + 17·4 + 18·5 + 19·6 + 35·7 = 879; 879 mod 103 = 55.
t("code 128 check symbol (PJJ123C → 55)", () => assert.equal(code128Values("PJJ123C").at(-2), 55));
t("code 128 encodes a tracking number deterministically", () => {
  const a = code128Values("TW12345678903");
  assert.deepEqual(a, code128Values("TW12345678903"));
  assert.equal(a[0], 104); assert.equal(a.at(-1), 106); assert.equal(a.length, 13 + 3);
  // Decode back: every data symbol maps to its character in set B.
  assert.equal(a.slice(1, -2).map((v) => String.fromCharCode(v + 32)).join(""), "TW12345678903");
  // Total modules: 11 per symbol + 13 for stop.
  assert.equal(code128Modules("TW12345678903").reduce((x, y) => x + y, 0), 11 * 15 + 13);
});
console.log(`${n} checks passed in total`);

/* ── Public milestones ── */
import { buildMilestones, nextMilestone } from "../src/lib/journey.ts";
const ev = (status: string, at: string) => ({ status: status as never, at });
const states = (m: ReturnType<typeof buildMilestones>) => m.map((x) => `${x.status}:${x.state}`).join(" ");
t("milestones: new domestic shipment", () => assert.equal(states(buildMilestones("created", [ev("created", "2026-01-01")], false)),
  "created:current awaiting_pickup:upcoming picked_up:upcoming processing:upcoming in_transit:upcoming out_for_delivery:upcoming delivered:upcoming"));
t("milestones: customs only when international", () => assert.ok(states(buildMilestones("created", [ev("created", "2026-01-01")], true)).includes("customs:upcoming")));
t("milestones: skipped steps are not implied", () => assert.equal(states(buildMilestones("in_transit", [ev("created", "1"), ev("in_transit", "2")], false)),
  "created:done in_transit:current out_for_delivery:upcoming delivered:upcoming"));
t("milestones: delivered shows only recorded steps, nothing upcoming", () => assert.equal(states(buildMilestones("delivered", [ev("created", "1"), ev("picked_up", "2"), ev("delivered", "3")], false)),
  "created:done picked_up:done delivered:done"));
t("milestones: delay is flagged after the last recorded step", () => assert.equal(states(buildMilestones("exception", [ev("created", "1"), ev("in_transit", "2"), ev("exception", "3")], false)),
  "created:done in_transit:done exception:flag out_for_delivery:upcoming delivered:upcoming"));
t("milestones: cancelled ends the line", () => assert.equal(states(buildMilestones("cancelled", [ev("created", "1"), ev("cancelled", "2")], false)), "created:done cancelled:flag"));
t("milestones: next expected step", () => assert.equal(nextMilestone(buildMilestones("in_transit", [ev("created", "1"), ev("in_transit", "2")], true))?.status, "customs"));
console.log(`${n} checks passed in total`);

/* ── Error normalisation (user-facing messages) ── */
import { httpMessage, isUserCancel, normalizeError } from "../src/lib/errors.ts";
const fe = (code: string) => Object.assign(new Error(`Firebase: internal detail (${code}) projects/secret-project`), { code });
t("wrong password and unknown user read the same", () => { assert.equal(normalizeError(fe("auth/wrong-password")).title, "Invalid email or password"); assert.equal(normalizeError(fe("auth/user-not-found")).title, normalizeError(fe("auth/invalid-credential")).title); });
t("auth network error", () => assert.equal(normalizeError(fe("auth/network-request-failed")).title, "Connection failed"));
t("too many attempts", () => assert.equal(normalizeError(fe("auth/too-many-requests")).title, "Too many attempts. Try again later."));
t("recent login required", () => assert.equal(normalizeError(fe("auth/requires-recent-login")).title, "Please sign in again to continue"));
t("token expiry flags the session as expired", () => { const n = normalizeError(fe("auth/user-token-expired")); assert.equal(n.title, "Session expired"); assert.equal(n.sessionExpired, true); });
t("firestore permission-denied, with or without prefix", () => { assert.equal(normalizeError(fe("permission-denied")).title, "Insufficient permissions"); assert.equal(normalizeError(fe("firestore/permission-denied")).title, "Insufficient permissions"); });
t("firestore unavailable", () => assert.equal(normalizeError(fe("unavailable")).title, "Service temporarily unavailable"));
t("unknown auth code falls back to sign-in failed", () => assert.equal(normalizeError(fe("auth/something-new")).title, "Sign-in failed"));
t("unknown error falls back safely, never the raw text", () => { const n = normalizeError(new Error("ECONNRESET at db.internal/shipments token=abc")); assert.equal(n.title, "Something went wrong"); assert.equal(n.description, undefined); });
t("raw Firebase text never reaches the title", () => ["auth/invalid-credential", "permission-denied", "auth/whatever"].forEach((c) => assert.ok(!/Firebase|projects\//.test(normalizeError(fe(c)).title + (normalizeError(fe(c)).description ?? "")))));
t("timeouts", () => assert.equal(normalizeError(Object.assign(new Error("x"), { name: "TimeoutError" })).title, "Request timed out"));
t("fetch network failure", () => assert.equal(normalizeError(new TypeError("Failed to fetch")).title, "Connection failed"));
t("HTTP statuses", () => { assert.equal(httpMessage(429).title, "Too many requests. Try again shortly."); assert.equal(httpMessage(503).title, "Service temporarily unavailable"); assert.equal(httpMessage(401).sessionExpired, true); assert.equal(httpMessage(500).title, "Request failed"); });
t("closing the Google pop-up is not an error", () => { assert.ok(isUserCancel(fe("auth/popup-closed-by-user"))); assert.ok(!isUserCancel(fe("auth/invalid-credential"))); });
console.log(`${n} checks passed in total`);
