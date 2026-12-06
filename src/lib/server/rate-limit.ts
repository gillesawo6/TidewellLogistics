import "server-only";
import { ActionError, clientIp } from "./auth";

/**
 * Sliding-window limiter kept in process memory. Good for a single server instance;
 * on a multi-instance host swap the store for Redis/Upstash or Firestore counters.
 */
const buckets = new Map<string, number[]>();

export function hit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return true;
}

export async function limitByIp(scope: string, limit: number, windowMs: number) {
  const ip = await clientIp();
  if (!hit(`${scope}:${ip}`, limit, windowMs)) {
    throw new ActionError("Too many attempts. Please wait a minute and try again.", "rate_limited");
  }
}
