"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { WifiOff } from "lucide-react";
import { clientAuth, clientDb, firebaseWebConfigured } from "@/lib/firebase/client";
import { AUTHZ_COLLECTION, evaluateAccess, publicOutcome, type AuthorizedUser } from "@/lib/staff-access";
import { AccessScreen } from "./AccessScreen";
import { currentProvider, signOutEverywhere } from "./access";

type State = "checking" | "ok" | "error";

/**
 * The admin's one place for authentication and authorization state in the browser.
 *
 * The server has already checked this request (session cookie + authorized_users, see lib/server/auth.ts) before
 * any admin HTML was sent, and checks again on every navigation and action. This gate adds what only the
 * browser can do:
 * - the Firebase user here must be the same person as the server session, or both are signed out;
 * - the person's own authorization record is watched live (one Firestore listener, not repeated reads), so a
 *   role change or revocation applies at once: the session ends and the refusal page appears;
 * - signing out in another tab ends this one too;
 * - a dropped connection keeps the page but says so, and the check resumes when it's back.
 * Until the first confirmation arrives the admin stays hidden behind "Verifying your access".
 */
export function AdminAuthGate({ serverUid, children }: { serverUid: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<State>("checking");
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const confirmed = useRef(false);
  const leaving = useRef(false);

  useEffect(() => {
    let unwatch: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const leave = async (to: string, endFirebase: boolean) => {
      if (leaving.current) return;
      leaving.current = true;
      if (endFirebase) await signOutEverywhere();
      else await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
      router.replace(to);
    };

    if (!firebaseWebConfigured) {
      // No Firebase in the browser: the admin can't be confirmed, so it stays hidden behind the error screen.
      setState("error");
      return;
    }
    const unauth = onAuthStateChanged(clientAuth, async (user) => {
      unwatch?.();
      unwatch = null;
      if (!user) return leave(`/login?expired=1&next=${encodeURIComponent(pathname)}`, true);
      if (user.uid !== serverUid) return leave(`/login?next=${encodeURIComponent(pathname)}`, true);

      let provider: string | null = null;
      try {
        provider = await currentProvider(user);
      } catch {
        /* offline: decided by the snapshot below once the token can be read */
      }
      // No answer in 12 seconds is a failed check, never a pass.
      if (!confirmed.current) timer = setTimeout(() => !confirmed.current && setState("error"), 12_000);
      unwatch = onSnapshot(
        doc(clientDb, AUTHZ_COLLECTION, user.uid),
        async (snap) => {
          if (!provider) provider = await currentProvider(user).catch(() => null);
          const d = evaluateAccess(snap.exists() ? (snap.data() as Partial<AuthorizedUser>) : null, { email: user.email, provider });
          if (!d.ok) return leave(`/access-denied?r=${publicOutcome(d.reason)}`, false);
          confirmed.current = true;
          if (timer) clearTimeout(timer);
          setOffline(false);
          setState("ok");
        },
        () => {
          // Permission or network failure. Before confirmation: a recoverable error. After: keep working
          // (the server still checks every request) and say the live check is paused.
          if (confirmed.current) setOffline(true);
          else setState("error");
        },
      );
    });

    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      unauth();
      unwatch?.();
      if (timer) clearTimeout(timer);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
    // pathname is read only for the return address; re-subscribing on every navigation would re-read for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverUid, router, attempt]);

  return (
    <>
      {state === "checking" && <AccessScreen />}
      {state === "error" && (
        <AccessScreen
          state="error"
          onRetry={() => {
            confirmed.current = false;
            setState("checking");
            setAttempt((n) => n + 1);
          }}
          onSignOut={async () => {
            await signOutEverywhere();
            router.replace("/login");
          }}
        />
      )}
      {offline && state === "ok" && (
        <div role="status" className="fixed inset-x-0 top-0 z-[85] flex items-center justify-center gap-2 bg-ink px-4 py-2 text-sm text-white">
          <WifiOff aria-hidden className="size-4" /> Connection lost. Your access will be re-checked when you&rsquo;re back online.
        </div>
      )}
      <div hidden={state !== "ok"}>{children}</div>
    </>
  );
}
