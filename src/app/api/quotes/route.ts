import { NextResponse } from "next/server";
import { quoteRequestSchema } from "@/lib/validation";
import { assertSameOrigin, getSession, ActionError } from "@/lib/server/auth";
import { limitByIp } from "@/lib/server/rate-limit";
import { createQuote, newQuoteId } from "@/lib/server/quotes";
import { FileRejected, MAX_FILES, saveUpload } from "@/lib/server/files";
import { resolveCity } from "@/lib/server/locations";
import { handleError } from "@/lib/server/http";

export async function POST(req: Request) {
  try {
    await assertSameOrigin();
    await limitByIp("quote", 6, 10 * 60_000);
    const form = await req.formData();
    const raw = JSON.parse(String(form.get("payload") ?? "{}"));
    const input = quoteRequestSchema.parse(raw);
    if (input.website) return NextResponse.json({ ok: true }); // honeypot: pretend success to bots, store nothing

    // Re-validate country/city server-side: a dataset city must exist in that country; manual entries are kept as typed.
    for (const key of ["origin", "destination"] as const) {
      const p = input[key];
      if (!p.manual) {
        const c = resolveCity(p.countryCode, p.city, p);
        if (!c) throw new ActionError(`${key === "origin" ? "Origin" : "Destination"}: ${p.city} isn't a city in ${p.countryName}. Pick one from the list or type it as a manual entry.`, "invalid");
        p.lat = c.lat;
        p.lng = c.lng;
      }
    }

    const files = form.getAll("documents").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length > MAX_FILES) throw new ActionError(`Attach up to ${MAX_FILES} files.`);
    const session = await getSession();
    const id = newQuoteId();
    const docs = [];
    for (const f of files) docs.push(await saveUpload(f, `quotes/${id}`, session?.email ?? input.contact.email));

    const q = await createQuote(input, docs, session, id);
    return NextResponse.json({ ok: true, id: q.id, reference: q.reference, token: q.accessToken });
  } catch (e) {
    if (e instanceof FileRejected) return NextResponse.json({ error: e.message, fields: { documents: e.message } }, { status: 422 });
    return handleError(e);
  }
}
