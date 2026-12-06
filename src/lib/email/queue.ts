import "server-only";
import { after } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getSettings } from "@/lib/server/content";
import { sha256 } from "@/lib/server/ids";
import type { EmailRecord } from "@/lib/domain";
import { emailFrom, getProvider } from "./providers";
import { TEMPLATES, type TemplateData, type TemplateName } from "./templates";

const MAX_ATTEMPTS = 5;
const BACKOFF_MIN = [1, 5, 15, 60, 240]; // minutes before attempt n+1

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/**
 * Queue an email. The document id is a hash of the idempotency key, so the same event
 * (e.g. "quote:abc:received") can never produce two messages even if the caller retries.
 * Delivery runs after the HTTP response is sent; failures stay in the queue for retry.
 */
export async function enqueueEmail(opts: {
  key: string;
  template: TemplateName;
  to: string;
  data: Record<string, unknown>;
  related?: { kind: string; id: string };
}): Promise<{ id: string; duplicate: boolean }> {
  const settings = await getSettings();
  const rendered = TEMPLATES[opts.template](settings, { ...opts.data, siteUrl: siteUrl() } as TemplateData);
  const id = sha256(opts.key).slice(0, 40);
  const rec: Omit<EmailRecord, "id"> = {
    idempotencyKey: opts.key,
    template: opts.template,
    to: opts.to.trim().toLowerCase(),
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    status: "queued",
    attempts: 0,
    lastError: null,
    provider: null as unknown as string,
    providerId: null,
    nextAttemptAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    sentAt: null,
    related: opts.related ?? null,
  };
  try {
    await adminDb().collection("emails").doc(id).create(rec);
  } catch (e: unknown) {
    if ((e as { code?: number }).code === 6 /* ALREADY_EXISTS */) return { id, duplicate: true };
    throw e;
  }
  runAfter(() => deliver(id));
  return { id, duplicate: false };
}

/** Admin notifications go to every address in Settings → notification emails. */
export async function notifyAdmins(keyBase: string, template: TemplateName, data: Record<string, unknown>, related?: { kind: string; id: string }) {
  const s = await getSettings();
  const to = s.notifyEmails.length ? s.notifyEmails : s.emails.slice(0, 1).map((e) => e.address);
  await Promise.all(to.map((addr) => enqueueEmail({ key: `${keyBase}:${addr}`, template, to: addr, data, related })));
}

function runAfter(fn: () => Promise<unknown>) {
  try {
    after(fn);
  } catch {
    // Outside a request scope (scripts): run now.
    void fn();
  }
}

/** Claims the message with a transaction so two workers never send it twice. */
export async function deliver(id: string): Promise<EmailRecord["status"]> {
  const db = adminDb();
  const ref = db.collection("emails").doc(id);
  const claimed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const r = snap.data() as EmailRecord;
    if (!["queued", "failed"].includes(r.status) || r.attempts >= MAX_ATTEMPTS) return null;
    tx.update(ref, { status: "sending", attempts: r.attempts + 1, lastAttemptAt: new Date().toISOString() });
    return { ...r, attempts: r.attempts + 1 };
  });
  if (!claimed) return (await ref.get()).data()?.status;

  let providerName = "unconfigured";
  try {
    const provider = getProvider();
    providerName = provider.name;
    const res = await provider.send({
      to: claimed.to,
      from: emailFrom(),
      subject: claimed.subject,
      html: claimed.html,
      text: claimed.text,
      idempotencyKey: claimed.idempotencyKey,
    });
    await ref.update({ status: res.status, provider: provider.name, providerId: res.providerId, sentAt: new Date().toISOString(), lastError: null, nextAttemptAt: null });
    return res.status;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[email] ${id} attempt ${claimed.attempts} failed:`, msg);
    const wait = BACKOFF_MIN[Math.min(claimed.attempts - 1, BACKOFF_MIN.length - 1)];
    await ref.update({
      status: "failed",
      provider: providerName,
      lastError: msg.slice(0, 500),
      nextAttemptAt: claimed.attempts >= MAX_ATTEMPTS ? null : new Date(Date.now() + wait * 60_000).toISOString(),
    });
    return "failed";
  }
}

/** Retries everything due. Called by /api/cron/emails on a schedule. */
export async function processDue(limit = 25) {
  const now = new Date().toISOString();
  const snap = await adminDb().collection("emails").where("nextAttemptAt", "<=", now).orderBy("nextAttemptAt").limit(limit).get();
  const results: Record<string, string> = {};
  for (const d of snap.docs) results[d.id] = (await deliver(d.id)) ?? "skipped";
  return results;
}

/** Manual retry from the admin: resets the attempt budget once. */
export async function retryEmail(id: string) {
  const ref = adminDb().collection("emails").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("Email not found");
  const r = snap.data() as EmailRecord;
  if (!["failed", "queued", "bounced"].includes(r.status)) throw new Error(`Cannot retry an email that is ${r.status}`);
  await ref.update({ status: "queued", attempts: 0, nextAttemptAt: new Date().toISOString() });
  return deliver(id);
}
