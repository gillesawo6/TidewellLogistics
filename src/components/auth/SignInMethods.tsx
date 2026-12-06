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
import { Banner } from "@/components/forms/AuthForms";

const MSG: Record<string, string> = {
  "auth/credential-already-in-use": "That Google account already belongs to a separate sign-in, so it can't be added here. Ask your administrator to remove the extra account; you can then link Google here.",
  "auth/email-already-in-use": "That email is already used by a separate sign-in. Ask your administrator to remove the extra account.",
  "auth/provider-already-linked": "That method is already linked to your account.",
  "auth/weak-password": "Use at least 8 characters, mixing words, numbers or symbols.",
  "auth/wrong-password": "That password isn't right.",
  "auth/invalid-credential": "That password isn't right.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site and try again.",
  "auth/network-request-failed": "No connection. Try again when you're back online.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes.",
};
const say = (e: unknown) => MSG[(e as { code?: string }).code ?? ""] ?? "That didn't work. Please try again.";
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
  const [msg, setMsg] = useState<{ tone: "ok" | "err" | "info"; text: string } | null>(null);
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
      setMsg({ tone: "info", text: "Confirmed. Now add the sign-in method again." });
    } catch (e) {
      setMsg({ tone: "err", text: say(e) });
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
        setMsg({ tone: "err", text: `Use the Google account for ${user!.email}. A different address can't be linked.` });
      } else setMsg({ tone: "ok", text: "Google is linked. You can now sign in either way, to the same account." });
    } catch (e) {
      if (code(e) === "auth/requires-recent-login") setNeedReauth(password ? "password" : "google");
      else if (code(e) !== "auth/popup-closed-by-user" && code(e) !== "auth/cancelled-popup-request") setMsg({ tone: "err", text: say(e) });
    } finally {
      setBusy(null);
      refresh((n) => n + 1);
    }
  }

  async function addPassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (pw.a.length < 8) return setMsg({ tone: "err", text: "Use at least 8 characters." });
    if (pw.a !== pw.b) return setMsg({ tone: "err", text: "The two passwords don't match." });
    setBusy("password");
    try {
      await linkWithCredential(user!, EmailAuthProvider.credential(user!.email!, pw.a));
      setPw({ a: "", b: "", current: "" });
      setMsg({ tone: "ok", text: "Password added. You can now sign in with your email too, to the same account." });
    } catch (err) {
      if (code(err) === "auth/requires-recent-login") setNeedReauth("google");
      else setMsg({ tone: "err", text: say(err) });
    } finally {
      setBusy(null);
      refresh((n) => n + 1);
    }
  }

  const Item = ({ p, on, detail, children }: { p: Provider; on: boolean; detail?: string; children?: React.ReactNode }) => (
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

  return (
    <div className="max-w-2xl">
      <p className="t-small">Signed in as <span className="font-semibold text-ink">{user.email}</span>. Account reference <span className="t-mono">{user.uid}</span>.</p>
      <ul className="mt-4 border-t border-ink/80">
        <Item p="google.com" on={!!google} detail={google?.email ?? undefined}>
          {!google && allowed.includes("google.com") && (
            <button type="button" className="btn btn-secondary" onClick={addGoogle} disabled={!!busy}>
              {busy === "google" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null} Link Google
            </button>
          )}
        </Item>
        <Item p="password" on={!!password}>
          {!password && allowed.includes("password") && (
            <form onSubmit={addPassword} className="grid gap-2 sm:w-72" noValidate>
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

      {msg && <div className="mt-6"><Banner tone={msg.tone}>{msg.text}</Banner></div>}
      <p className="t-small mt-8">Which methods you may use is set by your administrator. Linking never creates a second account: both methods open this one.</p>
    </div>
  );
}
