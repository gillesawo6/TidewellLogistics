"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The page's one scroll moment: a route line that draws down the steps as the section passes,
 * lighting each stop it reaches. Motion stays inside this section; reduced motion shows it complete.
 */
export function RouteSteps({ steps }: { steps: { title: string; body: string }[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setProgress(1);
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // 0 when the list's top reaches 75% of the viewport, 1 when its bottom reaches 55%.
      const start = vh * 0.75;
      const end = vh * 0.55;
      const p = (start - r.top) / (r.height + start - end);
      setProgress(Math.max(0, Math.min(1, p)));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);

  const marker = (i: number) =>
    `grid size-10 place-items-center rounded-full text-sm font-semibold transition-[background-color,color,box-shadow] duration-300 before:content-[attr(data-n)] ${
      progress >= i / (steps.length - 1) - 0.02
        ? "bg-accent text-white shadow-[0_0_0_6px_var(--color-accent-soft)]"
        : "bg-surface text-muted shadow-[0_0_0_1px_var(--color-line)]"
    }`;
  const line = "absolute w-px left-[19px] top-10 bottom-5 lg:-left-[41px] lg:top-5 lg:bottom-[calc(100%/var(--n)_-_20px)]";

  // Phones: each stop sits beside its step. Desktop: the stops hang in the gutter left of the column, each step
  // gets an equal share of the height, and the line ends on the last stop.
  return (
    <div className="relative pl-[60px] lg:h-full lg:pl-0" style={{ "--n": steps.length } as React.CSSProperties}>
      <span aria-hidden className={`${line} bg-line`} />
      <span aria-hidden className={`${line} origin-top bg-accent`} style={{ transform: `scaleY(${progress})` }} />
      <div aria-hidden className="absolute -left-[60px] bottom-0 top-0 z-10 hidden lg:block">
        {steps.map((s, i) => (
          <span key={s.title} data-n={i + 1} className={`absolute left-0 ${marker(i)}`} style={{ top: `calc(${i} * 100% / ${steps.length})` }} />
        ))}
      </div>
      <ol ref={ref} className="lg:flex lg:h-full lg:flex-col">
        {steps.map((s, i) => (
          <li key={s.title} className="relative py-5 lg:flex-1 lg:py-0">
            <span aria-hidden data-n={i + 1} className={`absolute -left-[60px] top-5 z-10 lg:hidden ${marker(i)}`} />
            <div className="pt-1.5">
              <h3 className="t-h3">{s.title}</h3>
              <p className="t-body mt-1.5 max-w-md">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
