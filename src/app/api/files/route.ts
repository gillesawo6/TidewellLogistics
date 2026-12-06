import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/server/auth";
import { getQuoteForViewer } from "@/lib/server/quotes";
import { getShipment } from "@/lib/server/shipments";
import { readStored } from "@/lib/server/files";
import { can } from "@/lib/rbac";

/** Private file download. Access follows the record the file belongs to. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams.get("path") ?? "";
  const t = req.nextUrl.searchParams.get("t");
  const m = /^(quotes|shipments)\/([A-Za-z0-9]{10,40})\/[^/]+$/.exec(p);
  if (!m || p.includes("..")) return new NextResponse("Not found", { status: 404 });
  const session = await getSession();
  let file: { name: string; contentType: string } | undefined;

  if (m[1] === "quotes") {
    const q = await getQuoteForViewer(m[2], { session, token: t });
    file = q?.documents.find((d) => d.path === p);
  } else {
    const s = await getShipment(m[2]);
    // Shipment documents are for staff with shipment access only (there are no customer accounts).
    const allowed = s && session && can(session.profile.role, "shipments.view");
    file = allowed ? s!.documents.find((d) => d.path === p) : undefined;
  }
  if (!file) return new NextResponse("Not found", { status: 404 });
  try {
    const buf = await readStored(p);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.name.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("File unavailable", { status: 404 });
  }
}
