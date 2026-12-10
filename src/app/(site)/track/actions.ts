"use server";

import { trackPublic, type PublicTracking } from "@/lib/server/shipments";
import { isValidTrackingFormat } from "@/lib/server/ids";
import { hit } from "@/lib/server/rate-limit";
import { clientIp } from "@/lib/server/auth";

/**
 * The latest public tracking record, for the PDF export. Same data, same validation and the same per-visitor
 * rate limit as the tracking page itself: nothing beyond what the page already shows.
 */
export async function latestTracking(tn: string): Promise<{ ok: true; t: PublicTracking } | { ok: false; reason: "invalid" | "limited" | "notfound" | "error" }> {
  const n = String(tn ?? "").replace(/\s+/g, "").toUpperCase();
  if (!isValidTrackingFormat(n)) return { ok: false, reason: "invalid" };
  if (!hit(`track:${await clientIp()}`, 40, 60_000)) return { ok: false, reason: "limited" };
  try {
    const t = await trackPublic(n);
    return t ? { ok: true, t } : { ok: false, reason: "notfound" };
  } catch (e) {
    console.error("[track.export]", { at: new Date().toISOString(), code: (e as { code?: unknown })?.code ?? null });
    return { ok: false, reason: "error" };
  }
}
