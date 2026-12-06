"use client";

import { ArrowUp } from "lucide-react";

/** Returns to the top of the page and moves focus to the skip link, so keyboard users land where the page starts. */
export function BackToTop() {
  return (
    <button
      type="button"
      className="group inline-flex min-h-11 items-center gap-2 text-ink transition-colors hover:text-accent"
      onClick={() => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        document.querySelector<HTMLElement>(".skip-link")?.focus({ preventScroll: true });
      }}
    >
      Back to top
      <ArrowUp aria-hidden className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5" />
    </button>
  );
}
