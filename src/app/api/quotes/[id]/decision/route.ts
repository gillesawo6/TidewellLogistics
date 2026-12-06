import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, getSession } from "@/lib/server/auth";
import { limitByIp } from "@/lib/server/rate-limit";
import { decideQuote } from "@/lib/server/quotes";
import { handleError } from "@/lib/server/http";

const body = z.object({ decision: z.enum(["accepted", "declined"]), reason: z.string().max(500).optional(), token: z.string().max(100).optional() });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    await limitByIp("decision", 20, 60_000);
    const { id } = await ctx.params;
    const b = body.parse(await req.json());
    const session = await getSession();
    const q = await decideQuote(id, b.decision, { session, token: b.token }, b.reason);
    return NextResponse.json({ ok: true, status: q.status });
  } catch (e) {
    return handleError(e);
  }
}
