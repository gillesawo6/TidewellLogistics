"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

/**
 * Application-wide toasts. Call `toast.success("Shipment created")` (or error, warning, info) from any client
 * code; <Toaster /> in the root layout shows them at the bottom of the screen.
 *
 * - Durations: success/info 4.5 s, warning 6 s, error 7 s; `duration: Infinity` keeps one until closed, and a
 *   toast with an action stays until it is used or closed.
 * - Hovering or focusing a toast pauses its countdown.
 * - At most three are shown; the rest wait their turn.
 * - The same message within a few seconds refreshes the existing toast instead of stacking a copy.
 */

export type ToastVariant = "success" | "error" | "warning" | "info";
export type ToastOptions = {
  description?: string;
  /** Milliseconds; Infinity to keep it until closed. */
  duration?: number;
  action?: { label: string; onClick: () => void };
  /** Same id replaces the earlier toast (e.g. a retrying request). */
  id?: string;
};
type Item = ToastOptions & { id: string; variant: ToastVariant; title: string; createdAt: number; closing: boolean; bump: number };

const DEFAULT_MS: Record<ToastVariant, number> = { success: 4500, info: 4500, warning: 6000, error: 7000 };
const MAX_VISIBLE = 3;
const DEDUPE_MS = 4000;

let items: Item[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let seq = 0;

function push(variant: ToastVariant, title: string, opts: ToastOptions = {}) {
  const now = Date.now();
  const same = items.find((t) => !t.closing && (opts.id ? t.id === opts.id : t.variant === variant && t.title === title && t.description === opts.description && now - t.createdAt < DEDUPE_MS));
  if (same) {
    items = items.map((t) => (t === same ? { ...t, ...opts, variant, title, createdAt: now, bump: t.bump + 1 } : t));
    emit();
    return same.id;
  }
  const id = opts.id ?? `t${++seq}`;
  items = [...items, { ...opts, id, variant, title, createdAt: now, closing: false, bump: 0 }];
  emit();
  return id;
}

function dismiss(id: string) {
  items = items.map((t) => (t.id === id ? { ...t, closing: true } : t));
  emit();
  // Remove after the exit transition.
  setTimeout(() => { items = items.filter((t) => t.id !== id); emit(); }, 220);
}

export const toast = {
  success: (title: string, opts?: ToastOptions) => push("success", title, opts),
  error: (title: string, opts?: ToastOptions) => push("error", title, opts),
  warning: (title: string, opts?: ToastOptions) => push("warning", title, opts),
  info: (title: string, opts?: ToastOptions) => push("info", title, opts),
  dismiss,
};

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => items;
const EMPTY: Item[] = [];
const serverSnapshot = () => EMPTY;

const ICON = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info } as const;
const TONE = { success: "text-ok", error: "text-danger", warning: "text-warn", info: "text-sea" } as const;

export function Toaster() {
  const all = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const visible = all.filter((t) => !t.closing).slice(0, MAX_VISIBLE).map((t) => t.id);
  const shown = all.filter((t) => t.closing || visible.includes(t.id));
  return (
    <section
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-center gap-2 px-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-5 sm:items-end sm:pb-5 print:hidden"
    >
      {shown.map((t) => <ToastCard key={t.id} t={t} />)}
    </section>
  );
}

function ToastCard({ t }: { t: Item }) {
  const [entered, setEntered] = useState(false);
  const paused = useRef(false);
  const remaining = useRef(t.duration ?? DEFAULT_MS[t.variant]);
  const started = useRef(Date.now());
  const persistent = !!t.action || t.duration === Infinity;

  useEffect(() => {
    const r = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(r);
  }, []);

  // Countdown, restarted when the same message arrives again (bump), paused on hover or focus.
  useEffect(() => {
    if (persistent) return;
    remaining.current = t.duration ?? DEFAULT_MS[t.variant];
    let timer: ReturnType<typeof setTimeout>;
    const run = () => {
      started.current = Date.now();
      timer = setTimeout(() => !paused.current && dismiss(t.id), remaining.current);
    };
    run();
    const onPause = () => { paused.current = true; clearTimeout(timer); remaining.current -= Date.now() - started.current; };
    const onResume = () => { if (!paused.current) return; paused.current = false; remaining.current = Math.max(remaining.current, 1500); run(); };
    const el = document.getElementById(`toast-${t.id}`);
    el?.addEventListener("pointerenter", onPause);
    el?.addEventListener("pointerleave", onResume);
    el?.addEventListener("focusin", onPause);
    el?.addEventListener("focusout", onResume);
    return () => {
      clearTimeout(timer);
      el?.removeEventListener("pointerenter", onPause);
      el?.removeEventListener("pointerleave", onResume);
      el?.removeEventListener("focusin", onPause);
      el?.removeEventListener("focusout", onResume);
    };
  }, [t.id, t.bump, t.variant, t.duration, persistent]);

  const Icon = ICON[t.variant];
  const urgent = t.variant === "error";
  const shown = entered && !t.closing;
  return (
    <div
      id={`toast-${t.id}`}
      role={urgent ? "alert" : "status"}
      aria-live={urgent ? "assertive" : "polite"}
      aria-atomic="true"
      className={`pointer-events-auto flex w-full max-w-[400px] items-start gap-3 rounded-2xl bg-surface px-4 py-3 shadow-[0_0_0_1px_var(--color-line),var(--shadow-lift)] transition-[opacity,transform] duration-200 ease-[var(--ease-out)] ${shown ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`}
    >
      <Icon aria-hidden className={`mt-0.5 size-[18px] shrink-0 ${TONE[t.variant]}`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug text-ink">{t.title}</p>
        {t.description && <p className="mt-0.5 text-[0.84rem] leading-snug text-muted">{t.description}</p>}
        {t.action && (
          <button type="button" onClick={() => { t.action!.onClick(); dismiss(t.id); }} className="mt-2 text-sm font-semibold text-accent hover:underline">
            {t.action.label}
          </button>
        )}
      </div>
      <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="-mr-1 grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink">
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
