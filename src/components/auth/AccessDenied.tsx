"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { Check, Copy, Lock, ShieldOff, WifiOff } from "lucide-react";
import { clientAuth, firebaseWebConfigured } from "@/lib/firebase/client";
import { AuthUtility } from "@/app/(site)/(auth)/AuthShell";
import { safeNext, signOutEverywhere } from "./access";

const COPY = {
  not_authorized: {
    icon: Lock,
    title: "Access to the administration portal is restricted",
    body: "You're signed in, but this account hasn't been granted access to the administration portal.",
  },
  disabled: {
    icon: ShieldOff,
    title: "Access for this account is turned off",
    body: "Access to the administration portal has been disabled or withdrawn for this account.",
  },
  error: {
    icon: WifiOff,
    title: "We couldn't confirm your access",
    body: "The check didn't complete, usually because of the connection. You have not been let in.",
  },
} as const;

/**
 * Where every refused sign-in ends. Calm, specific to the person's own account, and silent about everyone else:
 * no staff list, no roles, no rules. Any server session is cleared on arrival; the Firebase sign-in ends with
 * the sign-out button (or "Try again" for a failed check).
 */
export function AccessDenied({ reason, next }: { reason: keyof typeof COPY; next?: string }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const c = COPY[reason];
  const Icon = c.icon;

  useEffect(() => {
    if (reason !== "error") fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    if (!firebaseWebConfigured) return;
    return onAuthStateChanged(clientAuth, setUser);
  }, [reason]);

  async function leave() {
    setBusy(true);
    await signOutEverywhere();
    router.replace("/login");
  }

  return (
    <AuthUtility
      icon={<Icon className="size-6" aria-hidden strokeWidth={1.75} />}
      title={c.title}
      back={null}
      lead={
        <>
          <p>{c.body}</p>
          {reason !== "error" && <p className="mt-3">If you believe this is an error, contact your platform administrator.</p>}
        </>
      }
      footnote="Access to the portal is managed by your platform administrator."
    >
      {user && reason !== "error" && (
        <dl className="mb-8 border-y border-line">
          <div className="grid gap-1 py-4 sm:grid-cols-[8rem_1fr] sm:gap-4">
            <dt className="t-tag pt-0.5 text-[0.7rem] text-muted">Signed in as</dt>
            <dd className="break-all font-medium">{user.email ?? "Unknown address"}</dd>
          </div>
          {reason === "not_authorized" && (
            <div className="grid gap-1 border-t border-line py-4 sm:grid-cols-[8rem_1fr] sm:gap-4">
              <dt className="t-tag pt-0.5 text-[0.7rem] text-muted">Account reference</dt>
              <dd>
                <span className="t-mono block break-all text-sm">{user.uid}</span>
                <button
                  type="button"
                  className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink-2 hover:text-ink"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(user.uid).catch(() => {});
                    setCopied(true);
                  }}
                >
                  {copied ? <Check aria-hidden className="size-4 text-ok" /> : <Copy aria-hidden className="size-4" />}
                  {copied ? "Copied" : "Copy for your administrator"}
                </button>
              </dd>
            </div>
          )}
        </dl>
      )}
      <div className="flex flex-wrap gap-3">
        {reason === "error" ? (
          <>
            <button type="button" className="btn btn-primary" onClick={() => router.replace(`/login?next=${encodeURIComponent(safeNext(next))}`)}>
              Try again
            </button>
            <button type="button" className="btn btn-secondary" onClick={leave} disabled={busy}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary" onClick={leave} disabled={busy}>
              {busy ? "Signing out…" : "Sign out and return to sign-in"}
            </button>
          </>
        )}
      </div>
    </AuthUtility>
  );
}
