import { NextResponse, type NextRequest } from "next/server";
import { getCountry, searchCities } from "@/lib/server/locations";

export function GET(req: NextRequest) {
  const country = req.nextUrl.searchParams.get("country") ?? "";
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  if (!getCountry(country)) return NextResponse.json({ error: "Unknown country code" }, { status: 400 });
  const data = searchCities(country, q, 60);
  return NextResponse.json(data, { headers: { "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" } });
}
