/**
 * What a server action returns to ActionForm: success, a form-level error, or field errors.
 * `code` is structured (never shown): "unauthenticated" makes the client end the session and go to sign-in.
 */
export type FormState = { ok?: boolean; error?: string; description?: string; code?: "unauthenticated" | "forbidden" | "invalid" | "not_found" | "conflict" | "rate_limited" | "server"; fields?: Record<string, string> } | null;
