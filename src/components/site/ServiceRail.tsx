"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { Photo } from "@/components/ui/Photo";

type Item = { slug: string; title: string; summary: string; image: string; imageAlt: string; tag: string };

/**
 * An editorial horizontal rail of services. Native horizontal scroll with snap does the work, so touch,
 * trackpads, Shift+wheel and keyboard (Tab moves card to card) all behave as the platform expects. On top:
 * mouse drag with a flick, previous / next buttons and a progress line. Every card is a plain link.
 */
export function ServiceRail({ items, labelledBy }: { items: Item[]; labelledBy: string }) {
  const rail = useRef<HTMLUListElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const [edge, setEdge] = useState<{ start: boolean; end: boolean }>({ start: true, end: false });

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = el.scrollWidth - el.clientWidth;
      const p = max > 0 ? el.scrollLeft / max : 1;
      // The bar is as wide as the visible share and travels with the scroll.
      const share = max > 0 ? el.clientWidth / el.scrollWidth : 1;
      if (bar.current) bar.current.style.transform = `translateX(${(p * (1 / share - 1) * 100).toFixed(2)}%)`;
      if (bar.current) bar.current.style.width = `${(share * 100).toFixed(2)}%`;
      setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft > max - 4 });
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    el.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);

    // Mouse drag (touch and pen already scroll natively). A flick carries on, then snap settles it.
    let down = false;
    let moved = 0;
    let startX = 0;
    let startLeft = 0;
    let lastX = 0;
    let lastT = 0;
    let v = 0;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true;
      moved = 0;
      startX = lastX = e.clientX;
      startLeft = el.scrollLeft;
      lastT = performance.now();
      v = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 6 && el.dataset.dragging !== "true") {
        el.dataset.dragging = "true";
        el.setPointerCapture(e.pointerId);
      }
      if (el.dataset.dragging === "true") {
        el.scrollLeft = startLeft - dx;
        const now = performance.now();
        v = (e.clientX - lastX) / Math.max(1, now - lastT);
        lastX = e.clientX;
        lastT = now;
      }
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      if (el.dataset.dragging !== "true") return;
      // Project the flick forward (px/ms × ~280 ms), then let scroll-snap pick the card.
      const target = el.scrollLeft - v * 280;
      delete el.dataset.dragging;
      el.scrollTo({ left: target, behavior: "smooth" });
    };
    // A drag must not also follow the link it ended on.
    const onClick = (e: MouseEvent) => {
      if (moved > 6) {
        e.preventDefault();
        e.stopPropagation();
        moved = 0;
      }
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    return () => {
      el.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
      cancelAnimationFrame(raf);
    };
  }, []);

  function step(dir: 1 | -1) {
    const el = rail.current;
    const card = el?.querySelector<HTMLElement>("li");
    if (!el || !card) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * (card.offsetWidth + 24), behavior: reduce ? "auto" : "smooth" });
  }

  const ctrl =
    "grid size-12 place-items-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--color-line)] transition-[transform,opacity,box-shadow] duration-200 hover:shadow-[0_0_0_1px_#c9c1b1] active:scale-95 disabled:opacity-35 disabled:active:scale-100";

  return (
    <div>
      <ul ref={rail} className="rail pb-2" aria-labelledby={labelledBy}>
        {items.map((m, i) => (
          <li key={m.slug}>
            <Link href={`/services/${m.slug}`} className="group block focus-visible:outline-offset-4" draggable={false}>
              <div className="photo-frame aspect-[4/5] !rounded-[6px]">
                <Photo src={m.image} alt={m.imageAlt} frame={4 / 5} sizes="(max-width: 1024px) 82vw, 30vw" />
              </div>
              <p className="t-tag mt-5 flex items-center gap-3 text-muted">
                <span className="text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span aria-hidden className="h-px w-6 bg-line" />
                {m.tag}
              </p>
              <h3 className="mt-3 flex items-start justify-between gap-4 text-[clamp(1.5rem,2vw,1.9rem)] font-semibold leading-[1.05] tracking-[-0.035em]">
                {m.title}
                <ArrowUpRight aria-hidden className="mt-1 size-5 shrink-0 text-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
              </h3>
              <p className="t-body mt-2 max-w-[34ch] text-[0.95rem]">{m.summary}</p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="wrap mt-6 flex items-center gap-6">
        <div className="relative h-px flex-1 overflow-hidden bg-line" aria-hidden>
          <span ref={bar} className="absolute inset-y-0 left-0 bg-ink transition-[width] duration-200" />
        </div>
        <div className="flex gap-2">
          <button type="button" className={ctrl} onClick={() => step(-1)} disabled={edge.start} aria-label="Previous services">
            <ArrowLeft aria-hidden className="size-5" />
          </button>
          <button type="button" className={ctrl} onClick={() => step(1)} disabled={edge.end} aria-label="Next services">
            <ArrowRight aria-hidden className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
