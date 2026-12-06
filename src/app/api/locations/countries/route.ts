import { NextResponse } from "next/server";
import { listCountries } from "@/lib/server/locations";

export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(listCountries(), { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
