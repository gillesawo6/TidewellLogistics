"use client";

import { useEffect, useState } from "react";
import {
  EmailAuthProvider, GoogleAuthProvider, linkWithCredential, linkWithPopup, onAuthStateChanged, reauthenticateWithCredential,
  reauthenticateWithPopup, unlink, type User,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { Check, KeyRound, Loader2 } from "lucide-react";
import { clientAuth, clientDb } from "@/lib/firebase/client";
import { AUTHZ_COLLECTION, PROVIDER_LABEL, isProvider, type Provider } from "@/lib/staff-access";
import { toast } from "@/components/ui/toast";
import { isUserCancel, logError } from "@/lib/errors";

/** Firebase errors through the shared dictionary; the technical detail goes to the developer log only. */
const say = (e: unknown) => logError("sign-in-methods", e);
const code = (e: unknown) => (e as { code?: string }).code ?? "";

/**
 * Link Google and email + password to one Firebase account (one UID), with Firebase's own linking APIs.
 * Each link needs the person to prove both sides: they are signed in here, and they complete Google's sign-in
 * or choose a password for this same address. A Google account for a different address is refused, so a
 * mailbox someone else controls can never become a way into this account. Nothing is merged automatically.
 */
export function SignInMethods() {
  const [user, setUser] = useState<User | null>(null);
  const [allowed, setAllowed] = useState<Provider[] | null>(null);
  const [, refresh] = useState(0);
  // Outcomes are reported as toasts; field rules (length, match) as warnings.
  const setMsg = (m: { tone: "ok" | "err" | "info" | "warn"; text: string; description?: string } | null) => {
    if (!m) return;
    if (m.tone === "ok") toast.success(m.text);
    else if (m.tone === "err") toast.error(m.text, { description: m.description });
    else if (m.tone === "warn") toast.warning(m.text);
    else toast.info(m.text);
  };
  const [busy, setBusy] = useState<null | "google" | "password" | "reauth">(null);
  const [pw, setPw] = useState({ a: "", b: "", current: "" });
  const [needReauth, setNeedReauth] = useState<null | "google" | "password">(null);

  useEffect(
    () =>
      onAuthStateChanged(clientAuth, async (u) => {
        setUser(u);
        if (!u) return;
        const snap = await getDoc(doc(clientDb, AUTHZ_COLLECTION, u.uid)).catch(() => null);
        const list = snap?.exists() ? (snap.get("allowedProviders") as unknown[]) : [];
        setAllowed(Array.isArray(list) ? list.filter(isProvider) : []);
      }),
    [],
  );

  if (!user || !allowed) return <p className="flex items-center gap-2 text-sm text-muted"><Loader2 aria-hidden className="size-4 animate-spin" /> Loading your sign-in methods…</p>;

  const linked = (p: Provider) => user.providerData.find((x) => x.providerId === p);
  const google = linked("google.com");
  const password = linked("password");

  /** Firebase asks for a recent sign-in before linking. Prove it with whichever method is already linked. */
  async function reauth(current?: string) {
    setBusy("reauth");
    try {
      if (password && current) await reauthenticateWithCredential(user!, EmailAuthProvider.credential(user!.email!, current));
      else if (google) await reauthenticateWithPopup(user!, new GoogleAuthProvider());
      setNeedReauth(null);
      toast.info("Identity confirmed", { description: "Add the sign-in method again." });
    } catch (e) {
      { const m = say(e); setMsg({ tone: "err", text: m.title, description: m.description }); }
    } finally {
      setBusy(null);
    }
  }

  async function addGoogle() {
    setMsg(null);
    setBusy("google");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ login_hint: user!.email ?? "", prompt: "select_account" });
      const res = await linkWithPopup(user!, provider);
      const g = res.user.providerData.find((x) => x.providerId === "google.com");
      if (!g?.email || g.email.toLowerCase() !== (user!.email ?? "").toLowerCase()) {
        // A different Google address must not open this account: undo the link straight away.
        await unlink(res.user, "google.com").catch(() => {});
        toast.error("Different Google account", { description: `Use the Google account for ${user!.email}.` });
      } else toast.success("Google linked", { description: "You can now sign in either way, to the same account." });
    } catch (e) {
      if (code(e) === "auth/requires-recent-login") setNeedReauth(password ? "password" : "google");
      else if (!isUserCancel(e)) { const m = say(e); setMsg({ tone: "err", text: m.title, description: m.description }); }
    } finally {
      setBusy(null);
      refresh((n) => n + 1);
    }
  }

  async function addPassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (pw.a.length < 8) return void toast.warning("Password does not meet security requirements", { description: "Use at least 8 characters." });
    if (pw.a !== pw.b) return setMsg({ tone: "warn", text: "Passwords don't match" });
    setBusy("password");
    try {
      await linkWithCredential(user!, EmailAuthProvider.credential(user!.email!, pw.a));
      setPw({ a: "", b: "", current: "" });
      toast.success("Password added", { description: "You can now sign in with your email too, to the same account." });
    } catch (err) {
      if (code(err) === "auth/requires-recent-login") setNeedReauth("google");
      else { const m = say(err); setMsg({ tone: "err", text: m.title, description: m.description }); }
    } finally {
      setBusy(null);
      refresh((n) => n + 1);
    }
  }

  return (
    <div className="max-w-2xl">
      <p className="t-small">Signed in as <span className="font-semibold text-ink">{user.email}</span>. Account reference <span className="t-mono">{user.uid}</span>.</p>
      <ul className="mt-4 border-t border-ink/80">
        <Item p="google.com" on={!!google} allowed={allowed} detail={google?.email ?? undefined}>
          {!google && allowed.includes("google.com") && (
            <button type="button" className="btn btn-secondary" onClick={addGoogle} disabled={!!busy}>
              {busy === "google" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null} Link Google
            </button>
          )}
        </Item>
        <Item p="password" on={!!password} allowed={allowed}>
          {!password && allowed.includes("password") && (
            <form onSubmit={addPassword} className="grid gap-2 sm:w-72" noValidate>
              {/* Tells password managers which account this new password belongs to. */}
              <input type="email" name="username" autoComplete="username" value={user.email ?? ""} readOnly hidden />
              <label className="sr-only" htmlFor="pw-a">New password</label>
              <input id="pw-a" type="password" autoComplete="new-password" placeholder="New password (8+ characters)" className="input" value={pw.a} onChange={(e) => setPw((x) => ({ ...x, a: e.target.value }))} />
              <label className="sr-only" htmlFor="pw-b">Repeat the password</label>
              <input id="pw-b" type="password" autoComplete="new-password" placeholder="Repeat it" className="input" value={pw.b} onChange={(e) => setPw((x) => ({ ...x, b: e.target.value }))} />
              <button className="btn btn-secondary" disabled={!!busy}>
                {busy === "password" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <KeyRound aria-hidden className="size-4" />} Add a password
              </button>
            </form>
          )}
        </Item>
      </ul>

      {needReauth && (
        <div className="mt-6 rounded-2xl bg-surface-2 p-5">
          <p className="font-semibold">Confirm it&rsquo;s you</p>
          <p className="t-small mt-1">For security, Firebase needs a recent sign-in before adding a method.</p>
          {needReauth === "password" && password ? (
            <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); reauth(pw.current); }}>
              <label className="sr-only" htmlFor="pw-current">Current password</label>
              <input id="pw-current" type="password" autoComplete="current-password" className="input max-w-xs" placeholder="Current password" value={pw.current} onChange={(e) => setPw((x) => ({ ...x, current: e.target.value }))} />
              <button className="btn btn-primary" disabled={busy === "reauth"}>Confirm</button>
            </form>
          ) : (
            <button type="button" className="btn btn-primary mt-3" onClick={() => reauth()} disabled={busy === "reauth"}>Confirm with Google</button>
          )}
        </div>
      )}

      <p className="t-small mt-8">Which methods you may use is set by your administrator. Linking never creates a second account: both methods open this one.</p>
    </div>
  );
}

/**
 * One sign-in method row. Declared at module level on purpose: a component defined inside another component's
 * render is a new type on every render, so React would unmount and remount the row (and the password inputs in
 * it) on each keystroke, dropping focus.
 */
function Item({ p, on, allowed, detail, children }: { p: Provider; on: boolean; allowed: Provider[]; detail?: string; children?: React.ReactNode }) {
  return (
    <li className="grid gap-3 border-b border-line py-5 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <p className="font-semibold">{PROVIDER_LABEL[p]}</p>
        <p className="t-small mt-0.5">
          {on ? <span className="inline-flex items-center gap-1.5 text-ok"><Check aria-hidden className="size-4" /> Linked{detail ? ` · ${detail}` : ""}</span> : allowed.includes(p) ? "Not linked yet" : "Not enabled for your account by your administrator"}
        </p>
      </div>
      {children}
    </li>
  );
}
