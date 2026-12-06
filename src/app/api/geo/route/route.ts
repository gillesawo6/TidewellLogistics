import { NextResponse, type NextRequest } from "next/server";

/**
 * Road routing from the public OSRM service (OpenStreetMap data). Used only for road freight,
 * where a drivable route exists; the response carries the routed geometry and distance.
 * Air and sea legs are drawn as a straight line and labelled as such in the UI.
 */
const cache = new Map<string, unknown>();

const pt = (s: string | null) => {
  const [lat, lng] = (s ?? "").split(",").map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

export async function GET(req: NextRequest) {
  const a = pt(req.nextUrl.searchParams.get("from"));
  const b = pt(req.nextUrl.searchParams.get("to"));
  if (!a || !b) return NextResponse.json({ error: "from and to must be lat,lng" }, { status: 400 });
  const key = `${a.lat.toFixed(3)},${a.lng.toFixed(3)};${b.lat.toFixed(3)},${b.lng.toFixed(3)}`;
  if (cache.has(key)) return NextResponse.json(cache.get(key));
  try {
    const r = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=simplified&geometries=geojson`,
      { headers: { "User-Agent": "LogisticsPlatform/1.0 (route preview)" }, signal: AbortSignal.timeout(8000) },
    );
    const j = (await r.json()) as { code: string; routes?: { distance: number; geometry: { coordinates: [number, number][] } }[] };
    if (j.code !== "Ok" || !j.routes?.length) {
      const data = { ok: false, reason: "No drivable route found between these points." };
      cache.set(key, data);
      return NextResponse.json(data);
    }
    const data = { ok: true, source: "OSRM / OpenStreetMap", distanceKm: Math.round(j.routes[0].distance / 1000), coordinates: j.routes[0].geometry.coordinates };
    if (cache.size > 500) cache.clear();
    cache.set(key, data);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ ok: false, reason: "Routing service unavailable." }, { status: 502 });
  }
}
