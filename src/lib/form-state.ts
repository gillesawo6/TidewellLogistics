/** What a server action returns to ActionForm: success, a form-level error, or field errors. */
export type FormState = { ok?: boolean; error?: string; fields?: Record<string, string> } | null;
