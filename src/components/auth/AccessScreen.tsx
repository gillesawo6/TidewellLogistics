"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { LogoMark } from "@/components/site/Logo";

/**
 * The full-screen state between signing in and arriving: nothing behind it (login form, admin or refusal) shows
 * until the check ends. "checking" is a calm progress state; "error" is recoverable, with retry and sign-out.
 */
export function AccessScreen({
  state = "checking", title, detail, onRetry, onSignOut, busy,
}: {
  state?: "checking" | "error";
  title?: string;
  detail?: string;
  onRetry?: () => void;
  onSignOut?: () => void;
  busy?: boolean;
}) {
  const checking = state === "checking";
  return (
    <div className="access-screen fixed inset-0 z-[90] grid place-items-center bg-ground px-[var(--gutter)]" role={checking ? "status" : "alert"} aria-live="polite" aria-busy={checking}>
      <div className="w-full max-w-[400px] text-center">
        <div className="relative mx-auto grid size-[72px] place-items-center">
          {checking ? (
            <svg viewBox="0 0 72 72" className="access-ring absolute inset-0 size-full" aria-hidden>
              <circle cx="36" cy="36" r="33" fill="none" stroke="var(--color-line)" strokeWidth="2" />
              <circle cx="36" cy="36" r="33" fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" strokeDasharray="52 156" />
            </svg>
          ) : (
            <span aria-hidden className="absolute inset-0 rounded-full shadow-[0_0_0_2px_var(--color-line)]" />
          )}
          <LogoMark className="size-10 text-ink" />
        </div>

        {checking ? (
          <>
            <p className="mt-8 text-[1.35rem] font-semibold tracking-[-0.025em]">{title ?? "Verifying your access…"}</p>
            <p className="t-body mt-2 text-[0.95rem]">{detail ?? "Please wait while we confirm your authorization."}</p>
            <div aria-hidden className="relative mx-auto mt-8 h-px w-40 overflow-hidden bg-line">
              <span className="access-line absolute inset-y-0 left-0 w-2/5 bg-ink" />
            </div>
          </>
        ) : (
          <>
            <p className="mt-8 flex items-center justify-center gap-2 text-[1.35rem] font-semibold tracking-[-0.025em]">
              <AlertTriangle aria-hidden className="size-5 text-accent" />
              {title ?? "We couldn't confirm your access"}
            </p>
            <p className="t-body mt-2 text-[0.95rem]">
              {detail ?? "The check didn't complete, usually because of the connection. You have not been let in; try again."}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {onRetry && (
                <button type="button" className="btn btn-primary" onClick={onRetry} disabled={busy}>
                  <RotateCw aria-hidden className="size-4" /> {busy ? "Checking…" : "Try again"}
                </button>
              )}
              {onSignOut && (
                <button type="button" className="btn btn-secondary" onClick={onSignOut} disabled={busy}>
                  Sign out
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
