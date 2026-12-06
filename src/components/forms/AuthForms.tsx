"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, Loader2 } from "lucide-react";
import {
  GoogleAuthProvider, linkWithCredential, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut,
  type AuthCredential, type User,
} from "firebase/auth";
import { clientAuth, firebaseWebConfigured } from "@/lib/firebase/client";
import { AccessScreen } from "@/components/auth/AccessScreen";
import { safeNext, signOutEverywhere, verifyAccess } from "@/components/auth/access";
import { Field } from "./Field";

/** Firebase errors in plain words. Wrong email and wrong password read the same, so neither is confirmed. */
const FB_ERR: Record<string, string> = {
  "auth/invalid-credential": "That email and password don't match.",
  "auth/wrong-password": "That email and password don't match.",
  "auth/user-not-found": "That email and password don't match.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes, or reset your password.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site, or sign in with email.",
  "auth/operation-not-allowed": "This sign-in method isn't switched on for the portal yet.",
  "auth/unauthorized-domain": "Google sign-in isn't set up for this web address yet.",
  "auth/credential-already-in-use": "That Google account is already used by a different sign-in. Your administrator can resolve it.",
  "auth/email-already-in-use": "That email is already used by a different sign-in. Your administrator can resolve it.",
};
const fbMessage = (e: unknown) => FB_ERR[(e as { code?: string }).code ?? ""] ?? "Something went wrong. Please try again.";
const codeOf = (e: unknown) => (e as { code?: string }).code ?? "";

/** A form-level message: a coloured rule, an icon and the text. Errors are alerts, confirmations are status. */
export function Banner({ tone, children }: { tone: "ok" | "err" | "info"; children: React.ReactNode }) {
  const Icon = tone === "ok" ? CheckCircle2 : tone === "info" ? Info : AlertCircle;
  const cls = tone === "ok" ? "border-ok bg-ok-soft text-ok" : tone === "info" ? "border-ink bg-surface-2 text-ink" : "border-danger bg-danger-soft text-danger";
  return (
    <div
      role={tone === "err" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-r-xl border-l-2 px-4 py-3 text-sm font-medium leading-snug ${cls}`}
    >
      <Icon aria-hidden className="mt-px size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

function PasswordInput(p: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...p} type={show ? "text" : "password"} className="input pr-12" />
      <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
        {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  );
}

/** The official multi-colour Google "G", as Google's sign-in branding asks. */
function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

type Phase = "init" | "form" | "verifying" | "error";

/**
 * Staff sign-in: Google or email and password, both resolving to one Firebase account.
 * After Firebase confirms who someone is, the access check runs behind a full-screen "Verifying your access"
 * state: own authorization record (Firestore SDK, under security rules), then the server session. Nothing
 * else shows until it ends: the admin, the refusal page, or this form again with a reason.
 */
/** Shown instead of a form when the build has no Firebase web config, rather than crashing the page. */
function SignInNotSetUp() {
  return (
    <Banner tone="err">
      Sign-in isn&rsquo;t set up on this site yet: the Firebase web settings are missing from this build. If you run the site, add the
      NEXT_PUBLIC_FIREBASE_* variables to the host (README, section 2) and deploy again.
    </Banner>
  );
}

export function LoginForm(props: { next?: string; notice?: string }) {
  return firebaseWebConfigured ? <LoginFormInner {...props} /> : <SignInNotSetUp />;
}

function LoginFormInner({ next, notice }: { next?: string; notice?: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("init");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "password" | "google">(null);
  // A Google credential waiting to be added to an existing password account (account-exists-with-different-credential).
  const pending = useRef<{ credential: AuthCredential; email: string } | null>(null);
  const started = useRef(false);

  const finish = useCallback(
    async (user: User) => {
      setPhase("verifying");
      const r = await verifyAccess(user);
      if (r.kind === "authorized") return router.replace(safeNext(next, r.home)); // the screen stays up until the admin replaces it
      if (r.kind === "not_authorized" || r.kind === "disabled") return router.replace(`/access-denied?r=${r.kind}`);
      if (r.kind === "not_configured") {
        await signOut(clientAuth).catch(() => {});
        setError("Your sign-in worked, but this server can't finish it: its Firebase admin key isn't set (FIREBASE_SERVICE_ACCOUNT_BASE64). If you run this site, see README section 2.");
        setBusy(null);
        return setPhase("form");
      }
      if (r.kind === "expired") {
        await signOut(clientAuth).catch(() => {});
        setError("Your sign-in expired. Please sign in again.");
        setBusy(null);
        return setPhase("form");
      }
      setBusy(null);
      setPhase("error");
    },
    [next, router],
  );

  // Arriving already signed in (a refresh, a return visit): check access straight away instead of showing the form.
  useEffect(() => {
    const off = onAuthStateChanged(clientAuth, (user) => {
      if (started.current) return;
      started.current = true;
      if (user) finish(user);
      else setPhase("form");
    });
    return off;
  }, [finish]);

  function routeFirebaseError(e: unknown) {
    const code = codeOf(e);
    if (code === "auth/user-disabled") return router.replace("/access-denied?r=disabled");
    // Sign-up is switched off for the project: a Google account with no staff account behind it.
    if (code === "auth/admin-restricted-operation") return router.replace("/access-denied?r=not_authorized");
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request" || code === "auth/user-cancelled") return;
    setError(fbMessage(e));
  }

  async function withPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const f: typeof fields = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) f.email = "Enter your work email address";
    if (!password) f.password = "Enter your password";
    setFields(f);
    if (Object.keys(f).length) return;
    setBusy("password");
    try {
      const { user } = await signInWithEmailAndPassword(clientAuth, email.trim(), password);
      const p = pending.current;
      if (p && user.email?.toLowerCase() === p.email.toLowerCase()) {
        // The person has now proven both: the Google account (Google verified its email) and this password.
        // Only then is Google added to this same account, so the UID and its authorization record stay as they are.
        try {
          await linkWithCredential(user, p.credential);
          setInfo("Google is now linked to your account. Next time, either way signs you in.");
        } catch (le) {
          if (codeOf(le) !== "auth/provider-already-linked") {
            await signOut(clientAuth).catch(() => {});
            pending.current = null;
            setBusy(null);
            return setError(fbMessage(le));
          }
        }
        pending.current = null;
      }
      await finish(user);
    } catch (err) {
      setBusy(null);
      routeFirebaseError(err);
    }
  }

  async function withGoogle() {
    setError(null);
    setInfo(null);
    setBusy("google");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const { user } = await signInWithPopup(clientAuth, provider);
      await finish(user);
    } catch (err) {
      setBusy(null);
      if (codeOf(err) === "auth/account-exists-with-different-credential") {
        const credential = GoogleAuthProvider.credentialFromError(err as never);
        const existing = (err as { customData?: { email?: string } }).customData?.email ?? "";
        if (credential && existing) {
          pending.current = { credential, email: existing };
          setEmail(existing);
          setPassword("");
          return setInfo("This email already signs in with a password. Enter that password once to add Google to the same account.");
        }
      }
      routeFirebaseError(err);
    }
  }

  async function retry() {
    const user = clientAuth.currentUser;
    if (!user) return setPhase("form");
    setBusy("password");
    await finish(user);
  }

  if (phase === "init") return <AccessScreen title="Checking your session…" detail="One moment." />;
  if (phase === "verifying") return <AccessScreen />;
  if (phase === "error")
    return (
      <AccessScreen
        state="error"
        busy={!!busy}
        onRetry={retry}
        onSignOut={async () => {
          await signOutEverywhere();
          setPhase("form");
        }}
      />
    );

  const disabled = !!busy;
  return (
    <div className="space-y-6">
      {notice && <Banner tone="ok">{notice}</Banner>}
      {info && <Banner tone="info">{info}</Banner>}

      <button type="button" onClick={withGoogle} disabled={disabled} className="btn btn-secondary btn-lg w-full gap-3">
        {busy === "google" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <GoogleG />}
        {busy === "google" ? "Waiting for Google…" : "Continue with Google"}
      </button>

      <div className="flex items-center gap-4" aria-hidden>
        <span className="h-px flex-1 bg-line" />
        <span className="t-tag text-[0.7rem] text-muted">or with email</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={withPassword} className="space-y-5" noValidate>
        <Field label="Work email" error={fields.email}>
          {(p) => <input {...p} type="email" autoComplete="username" inputMode="email" className="input" value={email} disabled={disabled} onChange={(e) => { setEmail(e.target.value); if (fields.email) setFields((f) => ({ ...f, email: undefined })); }} />}
        </Field>
        <Field label="Password" error={fields.password}>
          {(p) => <PasswordInput {...p} autoComplete="current-password" value={password} disabled={disabled} onChange={(e) => { setPassword(e.target.value); if (fields.password) setFields((f) => ({ ...f, password: undefined })); }} />}
        </Field>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="link-u text-sm font-medium text-ink-2">
            Forgot your password?
          </Link>
        </div>
        {error && <Banner tone="err">{error}</Banner>}
        <button className="btn btn-primary btn-lg w-full" disabled={disabled}>
          {busy === "password" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {busy === "password" ? "Signing in…" : pending.current ? "Sign in and link Google" : "Sign in"}
        </button>
      </form>

      <p className="border-t border-line pt-5 text-sm text-muted">
        Access is by invitation only. If you should have access, ask your administrator.
      </p>
    </div>
  );
}

/** Uses Firebase's own reset email. The answer is the same whether or not the address has an account. */
export function ForgotForm() {
  return firebaseWebConfigured ? <ForgotFormInner /> : <SignInNotSetUp />;
}

function ForgotFormInner() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address");
    setError(null);
    setState("busy");
    try {
      await sendPasswordResetEmail(clientAuth, email.trim(), { url: `${window.location.origin}/login?reset=1` });
    } catch (err) {
      const code = codeOf(err);
      if (code === "auth/network-request-failed" || code === "auth/too-many-requests" || code === "auth/invalid-email") {
        setError(fbMessage(err));
        return setState("idle");
      }
      // Anything else (no such account, for instance) gets the same answer as success.
    }
    setState("sent");
  }
  if (state === "sent")
    return (
      <div className="space-y-6">
        <Banner tone="ok">
          If <span className="break-all font-semibold">{email.trim()}</span> has a staff account with a password, a reset link is on its way.
        </Banner>
        <p className="t-small">Nothing after a few minutes? Check your spam folder. If you sign in with Google, you don&rsquo;t need a password.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/login" className="btn btn-primary">Back to sign in</Link>
          <button type="button" className="btn btn-secondary" onClick={() => setState("idle")}>Use another email</button>
        </div>
      </div>
    );
  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field label="Work email" error={error ?? undefined}>{(p) => <input {...p} type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <button className="btn btn-primary btn-lg w-full" disabled={state === "busy"}>
        {state === "busy" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {state === "busy" ? "Sending…" : "Email me a reset link"}
      </button>
    </form>
  );
}

export function SignOutButton({ className = "btn btn-ghost btn-sm" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await signOutEverywhere();
        router.replace("/login");
        router.refresh();
      }}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
