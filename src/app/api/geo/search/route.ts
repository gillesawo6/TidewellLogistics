import { NextResponse, type NextRequest } from "next/server";
import { hit } from "@/lib/server/rate-limit";
import { clientIp } from "@/lib/server/auth";

/**
 * Address geocoding via OpenStreetMap Nominatim (separate from CARTO, which only draws the map).
 * Cached for a day and throttled to respect Nominatim's usage policy (max 1 request/second).
 */
const cache = new Map<string, { at: number; data: unknown }>();
let last = 0;

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 160);
  const country = (req.nextUrl.searchParams.get("country") ?? "").toLowerCase().slice(0, 2);
  if (q.length < 3) return NextResponse.json([]);
  if (!hit(`geo:${await clientIp()}`, 30, 60_000)) return NextResponse.json({ error: "Too many searches" }, { status: 429 });

  const key = `${country}|${q.toLowerCase()}`;
  const c = cache.get(key);
  if (c && Date.now() - c.at < 86_400_000) return NextResponse.json(c.data);

  const wait = Math.max(0, last + 1100 - Date.now());
  if (wait) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", q);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  url.searchParams.set("addressdetails", "1");
  if (country) url.searchParams.set("countrycodes", country);
  try {
    const r = await fetch(url, { headers: { "User-Agent": "LogisticsPlatform/1.0 (address lookup)", "Accept-Language": "en" } });
    if (!r.ok) throw new Error(String(r.status));
    const raw = (await r.json()) as { display_name: string; lat: string; lon: string; address?: Record<string, string> }[];
    const data = raw.map((x) => ({
      label: x.display_name,
      lat: Number(x.lat),
      lng: Number(x.lon),
      city: x.address?.city ?? x.address?.town ?? x.address?.village ?? x.address?.county ?? "",
      countryCode: (x.address?.country_code ?? "").toUpperCase(),
    }));
    cache.set(key, { at: Date.now(), data });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Address search is unavailable right now. Enter the address manually." }, { status: 502 });
  }
}
