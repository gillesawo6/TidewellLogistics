import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import type { Shipment } from "@/lib/domain";
import { toRow, type OpsRow } from "@/lib/ops-shared";

export * from "@/lib/ops-shared";

const FIELDS = [
  "reference", "trackingNumber", "status", "mode", "customerName", "customerEmail", "recipient", "origin", "destination",
  "lastLocation", "estimatedDelivery", "deliveredAt", "exceptionNote", "createdAt", "updatedAt", "lastEventAt", "deliveryAddress",
] as const;

/** Most shipments the operational views read at once. The directory says when a result reached it. */
export const OPS_LIMIT = 2000;

/** Shipments booked in [from, to), newest first, as operational rows. */
export async function loadOpsRows(range: { from?: string; to?: string } = {}): Promise<{ rows: OpsRow[]; capped: boolean }> {
  let q = adminDb().collection("shipments").select(...FIELDS).orderBy("createdAt", "desc");
  if (range.from) q = q.where("createdAt", ">=", range.from);
  if (range.to) q = q.where("createdAt", "<", range.to);
  const snap = await q.limit(OPS_LIMIT).get();
  const today = new Date().toISOString().slice(0, 10);
  return { rows: snap.docs.map((d) => toRow(d.id, d.data() as Partial<Shipment>, today)), capped: snap.size >= OPS_LIMIT };
}

