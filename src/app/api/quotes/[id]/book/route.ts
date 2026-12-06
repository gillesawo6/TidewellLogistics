import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, getSession } from "@/lib/server/auth";
import { limitByIp } from "@/lib/server/rate-limit";
import { convertToShipment } from "@/lib/server/quotes";
import { handleError } from "@/lib/server/http";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    await limitByIp("book", 10, 60_000);
    const { id } = await ctx.params;
    const { token } = z.object({ token: z.string().max(100).optional() }).parse(await req.json().catch(() => ({})));
    const session = await getSession();
    const s = await convertToShipment(id, { session, token });
    return NextResponse.json({ ok: true, shipmentId: s.id, reference: s.reference, trackingNumber: s.trackingNumber });
  } catch (e) {
    return handleError(e);
  }
}
