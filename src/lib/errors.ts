/**
 * One place that turns technical errors into short, user-facing messages, and logs the technical detail for
 * developers separately. Safe on client and server. Explicit extension-free imports: no dependencies.
 *
 * Matching uses structured codes (Firebase `code`, HTTP status, DOMException names), never message text.
 */

export type UserMessage = { title: string; description?: string };
export type Normalized = UserMessage & {
  /** Where the error came from, for diagnostics only. */
  source: "auth" | "firestore" | "network" | "http" | "app" | "unknown";
  /** The structured code, for diagnostics only. Never shown to users. */
  code: string | null;
  /** True when the user must sign in again. */
  sessionExpired: boolean;
};

/** Firebase Authentication codes (firebase v13). Wrong email and wrong password read the same on purpose. */
const AUTH: Record<string, UserMessage> = {
  "auth/invalid-credential": { title: "Invalid email or password" },
  "auth/wrong-password": { title: "Invalid email or password" },
  "auth/user-not-found": { title: "Invalid email or password" },
  "auth/invalid-email": { title: "Invalid email address" },
  "auth/missing-password": { title: "Enter your password" },
  "auth/user-disabled": { title: "Account disabled" },
  "auth/too-many-requests": { title: "Too many attempts. Try again later." },
  "auth/network-request-failed": { title: "Connection failed", description: "Check your internet connection and try again." },
  "auth/requires-recent-login": { title: "Please sign in again to continue" },
  "auth/user-token-expired": { title: "Session expired" },
  "auth/invalid-user-token": { title: "Session expired" },
  "auth/email-already-in-use": { title: "Email already registered", description: "Your administrator can merge the accounts." },
  "auth/credential-already-in-use": { title: "Account already linked elsewhere", description: "Your administrator can resolve this." },
  "auth/provider-already-linked": { title: "Already linked to your account" },
  "auth/weak-password": { title: "Password does not meet security requirements", description: "Use at least 8 characters." },
  "auth/popup-blocked": { title: "Pop-up blocked", description: "Allow pop-ups for this site, or sign in with email." },
  "auth/operation-not-allowed": { title: "Sign-in method not enabled" },
  "auth/unauthorized-domain": { title: "Sign-in not set up for this address" },
  "auth/admin-restricted-operation": { title: "Access not authorized" },
  "auth/invalid-verification-code": { title: "Invalid verification code" },
  "auth/expired-action-code": { title: "Link expired", description: "Request a new one." },
  "auth/invalid-action-code": { title: "Link no longer valid", description: "Request a new one." },
  "auth/internal-error": { title: "Authentication temporarily unavailable" },
  "auth/quota-exceeded": { title: "Authentication temporarily unavailable" },
};

/** Firestore codes, with or without the "firestore/" prefix. */
const FIRESTORE: Record<string, UserMessage> = {
  "permission-denied": { title: "Insufficient permissions" },
  unauthenticated: { title: "Session expired" },
  unavailable: { title: "Service temporarily unavailable" },
  "deadline-exceeded": { title: "Request timed out" },
  "not-found": { title: "Record not found" },
  "already-exists": { title: "Record already exists" },
  "resource-exhausted": { title: "Too many requests. Try again shortly." },
  cancelled: { title: "Operation interrupted" },
  aborted: { title: "Operation interrupted", description: "Someone else changed this at the same time. Try again." },
};

const FALLBACK: UserMessage = { title: "Something went wrong" };
const SESSION_CODES = new Set(["auth/user-token-expired", "auth/invalid-user-token", "unauthenticated", "firestore/unauthenticated"]);

export function normalizeError(e: unknown): Normalized {
  const code = typeof (e as { code?: unknown })?.code === "string" ? (e as { code: string }).code : null;
  const name = (e as { name?: string })?.name;
  if (code?.startsWith("auth/")) return { ...(AUTH[code] ?? { title: "Sign-in failed" }), source: "auth", code, sessionExpired: SESSION_CODES.has(code) };
  const fs = code?.replace(/^firestore\//, "");
  if (fs && FIRESTORE[fs]) return { ...FIRESTORE[fs], source: "firestore", code, sessionExpired: SESSION_CODES.has(fs) };
  if (name === "AbortError" || name === "TimeoutError") return { title: "Request timed out", source: "network", code: name, sessionExpired: false };
  if (e instanceof TypeError && typeof navigator !== "undefined" && navigator.onLine === false) {
    return { title: "No internet connection", source: "network", code: "offline", sessionExpired: false };
  }
  if (e instanceof TypeError && /fetch|network/i.test(String((e as Error).message))) {
    // fetch() rejects with a TypeError only for network failures; its message differs per browser.
    return { title: "Connection failed", description: "Check your internet connection and try again.", source: "network", code: "fetch-failed", sessionExpired: false };
  }
  return { ...FALLBACK, source: "unknown", code, sessionExpired: false };
}

/** User message for an HTTP response status from our own API routes. */
export function httpMessage(status: number): Normalized {
  const m: UserMessage =
    status === 401 ? { title: "Session expired" }
    : status === 403 ? { title: "Access denied" }
    : status === 404 ? { title: "Not found" }
    : status === 409 ? { title: "Already changed by someone else", description: "Reload and try again." }
    : status === 413 ? { title: "File too large" }
    : status === 422 || status === 400 ? { title: "Invalid details" }
    : status === 429 ? { title: "Too many requests. Try again shortly." }
    : status === 502 || status === 503 || status === 504 ? { title: "Service temporarily unavailable" }
    : { title: "Request failed" };
  return { ...m, source: "http", code: String(status), sessionExpired: status === 401 };
}

/** Cancelled pop-ups and similar: the person chose to stop, so nothing should be shown. */
export const isUserCancel = (e: unknown) =>
  ["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"].includes((e as { code?: string })?.code ?? "");

/**
 * Developer diagnostics, kept apart from what users see. In development: the full error with stack, code,
 * operation, time and context. In production: operation, code and time only, never messages that might carry
 * personal data, tokens or document contents.
 */
export function logError(operation: string, e: unknown, context?: Record<string, string | number | boolean | null | undefined>) {
  const n = normalizeError(e);
  const at = new Date().toISOString();
  if (process.env.NODE_ENV !== "production") {
    console.error(`[${operation}]`, { at, source: n.source, code: n.code, context }, e);
  } else {
    console.error(`[${operation}]`, { at, source: n.source, code: n.code });
  }
  return n;
}
