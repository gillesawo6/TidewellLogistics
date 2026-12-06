import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import type { SessionUser } from "./auth";

export async function audit(actor: SessionUser | null, action: string, target: { kind: string; id: string }, details?: Record<string, unknown>) {
  try {
    await adminDb().collection("auditLogs").add({
      actorUid: actor?.uid ?? null,
      actorEmail: actor?.email ?? null,
      actorRole: actor?.profile.role ?? null,
      action,
      target,
      details: details ?? null,
      at: new Date().toISOString(),
    });
  } catch (e) {
    console.error("[audit] failed to write", action, e);
  }
}
