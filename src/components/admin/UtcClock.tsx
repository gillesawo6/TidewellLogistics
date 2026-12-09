"use client";

import { memo, useEffect, useState } from "react";
import { Clock } from "lucide-react";

/** HH:MM:SS in UTC, read straight from the system clock (toISOString is always UTC). */
const utcNow = () => new Date().toISOString().slice(11, 19);

/**
 * Live UTC clock for the admin header. Each tick is scheduled for the next whole second from the current system
 * time, so it never accumulates drift the way a fixed setInterval can, and only this small component re-renders.
 * The server can't know the browser's time, so it renders a placeholder and the time appears after mount.
 */
export const UtcClock = memo(function UtcClock() {
  const [time, setTime] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setTime(utcNow());
      timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-surface px-3 text-sm shadow-[0_0_0_1px_var(--color-line)]" title="Coordinated Universal Time">
      <Clock aria-hidden className="hidden size-4 text-accent sm:block" />
      <time className="t-mono font-medium text-ink" suppressHydrationWarning aria-live="off">
        {time ?? "--:--:--"}
      </time>
      <span className="text-xs font-semibold tracking-[0.04em] text-muted">UTC</span>
    </div>
  );
});
