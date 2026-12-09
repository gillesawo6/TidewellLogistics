"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { ChevronDown, KeyRound } from "lucide-react";
import { clientAuth, firebaseWebConfigured } from "@/lib/firebase/client";
import { SignOutButton } from "@/components/forms/AuthForms";
import { currentProvider } from "@/components/auth/access";

const PROVIDER_LABEL: Record<string, string> = { "google.com": "Google", password: "Email and password" };

/** "Gilles Awo" → "GA"; "gilles.awo@…" → "GA"; "ops@…" → "O". */
export function initials(name: string, email: string) {
  const source = name.trim() && !name.includes("@") ? name : email.split("@")[0];
  const words = source.split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? "?").slice(0, 1);
  return letters.toUpperCase();
}

/** "gilles.awo@x" → "Gilles Awo", when nothing better is known. */
const nameFromEmail = (email: string) =>
  email.split("@")[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") || email;

/**
 * The signed-in person, in the admin header.
 *
 * Identity comes from the Firebase account (one UID, whichever linked method was used to sign in): its photo
 * and display name. The role comes only from the server's reading of `authorized_users`, passed in as
 * `role`. Nothing here decides access. The account must be the same UID the server session belongs to, or
 * the badge falls back to the server's own record.
 */
export function ProfileBadge({ uid, name, email, role }: { uid: string; name: string; email: string; role: string }) {
  const [user, setUser] = useState<User | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!firebaseWebConfigured) return;
    return onAuthStateChanged(clientAuth, (u) => {
      const mine = u && u.uid === uid ? u : null;
      setUser(mine);
      setPhotoFailed(false);
      if (mine) currentProvider(mine).then(setProvider).catch(() => setProvider(null));
    });
  }, [uid]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Firebase display name first, then the name on the authorization record, then one made from the email.
  const display = user?.displayName?.trim() || (name && name !== email ? name : "") || nameFromEmail(email);
  // A photo on the account, or on any linked method (a Google link adds one even to an email sign-in).
  const photo = !photoFailed ? user?.photoURL || user?.providerData.find((p) => p.photoURL)?.photoURL || null : null;
  const linked = user?.providerData.map((p) => PROVIDER_LABEL[p.providerId] ?? p.providerId) ?? [];

  const avatar = (size: string) =>
    photo ? (
      // A plain img: Google serves profile photos only without a referrer, and they need no optimisation.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} className={`${size} rounded-full object-cover`} />
    ) : (
      <span aria-hidden className={`${size} grid place-items-center rounded-full bg-ink text-[0.72rem] font-semibold tracking-[0.02em] text-white`}>{initials(display, email)}</span>
    );

  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls="profile-menu"
        aria-label={`${display}, ${role}. Account menu`}
        className="flex h-10 items-center gap-2.5 rounded-xl bg-surface pl-1 pr-1.5 shadow-[0_0_0_1px_var(--color-line)] transition-colors hover:bg-surface-2/50 md:pr-2.5"
      >
        <span className="relative">
          {avatar("size-8")}
          <span aria-hidden className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-ok ring-2 ring-surface" title="Signed in" />
        </span>
        <span className="hidden min-w-0 text-left leading-tight md:block">
          <span className="block max-w-[160px] truncate text-sm font-semibold">{display}</span>
          <span className="block max-w-[160px] truncate text-[0.72rem] text-muted">{role}</span>
        </span>
        <ChevronDown aria-hidden className={`hidden size-4 text-muted transition-transform duration-200 md:block ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          id="profile-menu"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(300px,calc(100vw-32px))] origin-top-right rounded-2xl bg-surface p-2 shadow-[0_0_0_1px_var(--color-line),var(--shadow-lift)] animate-[menu_160ms_var(--ease-out)]"
        >
          <div className="flex items-center gap-3 p-3">
            {avatar("size-11")}
            <div className="min-w-0">
              <p className="truncate font-semibold">{display}</p>
              <p className="truncate text-sm text-muted">{email}</p>
            </div>
          </div>
          <dl className="mx-3 mb-2 space-y-1.5 border-t border-line pt-3 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Role</dt><dd className="text-right font-medium">{role}</dd></div>
            {provider && <div className="flex justify-between gap-3"><dt className="text-muted">Signed in with</dt><dd className="text-right font-medium">{PROVIDER_LABEL[provider] ?? provider}</dd></div>}
            {linked.length > 1 && <div className="flex justify-between gap-3"><dt className="text-muted">Linked methods</dt><dd className="text-right">{linked.join(", ")}</dd></div>}
          </dl>
          <div className="border-t border-line pt-1">
            <Link href="/admin/account" onClick={() => setOpen(false)} className="flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-surface-2/60">
              <KeyRound aria-hidden className="size-4 text-muted" /> My sign-in methods
            </Link>
            <SignOutButton className="flex min-h-10 w-full items-center rounded-xl px-3 text-left text-sm font-medium text-danger hover:bg-danger-soft/60" />
          </div>
        </div>
      )}
    </div>
  );
}
