import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ActionError } from "./auth";
import { FirebaseNotConfiguredError } from "@/lib/firebase/admin";
import { fieldErrors } from "@/lib/validation";

const STATUS: Record<ActionError["code"], number> = { unauthenticated: 401, forbidden: 403, invalid: 400, not_found: 404, conflict: 409, rate_limited: 429 };

/** Uniform JSON error responses for route handlers. */
export function handleError(e: unknown) {
  if (e instanceof ZodError) return NextResponse.json({ error: "Please check the highlighted fields.", fields: fieldErrors(e) }, { status: 422 });
  if (e instanceof ActionError) return NextResponse.json({ error: e.message }, { status: STATUS[e.code] });
  if (e instanceof FirebaseNotConfiguredError) {
    console.error(e.message);
    return NextResponse.json({ error: "The service is not connected to its database yet. Please try again later." }, { status: 503 });
  }
  console.error("[api]", e);
  return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
}
