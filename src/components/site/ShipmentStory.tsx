"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import { Words } from "@/components/motion/Words";

export type Scene = { label: string; title: string; body: string; image: string; alt: string; position?: string };

/**
 * The home page's signature moment: one shipment's journey in five scenes.
 *
 * Desktop: the section is pinned for one screen per scene. Each new photograph wipes up over the last one
 * and settles; scrolling back wipes it down again, so the motion always follows the scroll direction.
 * The headline rises word by word and a rail on the right shows where you are (and jumps to a scene).
 * Phones: the same scenes stacked, with the normal scroll reveals. Nothing is pinned, nothing is hijacked.
 */
export function ShipmentStory({ scenes, heading, eyebrow }: { scenes: Scene[]; heading: string; eyebrow: string }) {
  const root = useRef<HTMLElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(0);
  const n = scenes.length;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = -1;
    const update = () => {
      raf = 0;
      if (!desktop.matches) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const p = Math.min(1, Math.max(0, -r.top / total));
      const i = Math.min(n - 1, Math.floor(p * n));
      if (i !== last) {
        last = i;
        setActive(i);
      }
      if (fill.current) fill.current.style.transform = `scaleY(${p.toFixed(4)})`;
      // The visible photo keeps settling while its scene is on screen (1.06 → 1.0), tied to the scroll.
      if (!reduce) {
        const local = p * n - i;
        const img = el.querySelector<HTMLElement>(`[data-scene="${i}"] .story-media`);
        img?.style.setProperty("--zoom", (1.06 - Math.min(1, local) * 0.06).toFixed(4));
      }
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    desktop.addEventListener("change", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      desktop.removeEventListener("change", on);
      cancelAnimationFrame(raf);
    };
  }, [n]);

  function jump(i: number) {
    const el = root.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const total = el.offsetHeight - window.innerHeight;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: top + ((i + 0.35) / n) * total, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <section
      ref={root}
      id="how-it-works"
      data-nav-dark
      aria-labelledby="story-h"
      className="story relative bg-night text-white"
      style={{ "--n": n } as React.CSSProperties}
    >
      <div className="story-stage">
        <header className="story-head wrap relative z-20 pb-10 pt-20">
          <p className="t-tag text-white/70">{eyebrow}</p>
          <h2 id="story-h" data-reveal className="mt-3 max-w-[22ch] text-[clamp(1.6rem,2.4vw,2.1rem)] font-semibold leading-[1.08] tracking-[-0.03em] !text-white">
            <Words text={heading} />
          </h2>
        </header>

        <ol className="story-list relative">
          {scenes.map((s, i) => {
            const last = i === n - 1;
            return (
              <li
                key={s.label}
                data-scene={i}
                data-shown={i <= active}
                data-active={i === active}
                className="story-scene relative"
                style={{ zIndex: i + 1 }}
              >
                <div className="story-media relative aspect-[4/5] overflow-hidden sm:aspect-[16/10]" data-reveal="clip">
                  <Photo src={s.image} alt={s.alt} fill sizes="100vw" position={s.position} />
                  <div className="story-shade" aria-hidden />
                </div>
                <div className="story-copy wrap relative -mt-28 pb-16">
                  <p className="t-tag flex items-center gap-3 text-white/80">
                    <span className="text-[#f0b392]">{String(i + 1).padStart(2, "0")}</span>
                    <span aria-hidden className="h-px w-8 bg-white/40" />
                    {s.label}
                  </p>
                  <h3 data-reveal className="mt-4 max-w-[16ch] text-[clamp(2.2rem,5.2vw,5rem)] font-semibold leading-[0.96] tracking-[-0.045em] !text-white">
                    <Words text={s.title} />
                  </h3>
                  <p data-reveal="fade" className="mt-5 max-w-[46ch] text-[clamp(1rem,1.25vw,1.15rem)] leading-relaxed text-white/85">
                    {s.body}
                  </p>
                  {last && (
                    <Link href="/quote" className="btn btn-accent mt-8">
                      Request a quote <ArrowRight aria-hidden className="arrow size-4" />
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {/* Where you are in the journey. Buttons, so it is also a way to move between scenes. */}
        <nav aria-label="Journey scenes" className="story-rail absolute right-[max(var(--gutter),calc((100vw-1200px)/2))] top-1/2 z-30 hidden -translate-y-1/2">
          <div className="relative pl-5">
            <span aria-hidden className="absolute bottom-2 left-0 top-2 w-px bg-white/25" />
            <span ref={fill} aria-hidden className="absolute bottom-2 left-0 top-2 w-px origin-top bg-[#f0b392]" style={{ transform: "scaleY(0)" }} />
            <ul className="flex flex-col gap-1">
              {scenes.map((s, i) => (
                <li key={s.label}>
                  <button
                    type="button"
                    onClick={() => jump(i)}
                    aria-current={i === active ? "step" : undefined}
                    className={`t-tag flex min-h-9 items-center gap-3 rounded-md px-1 transition-colors duration-300 ${i === active ? "text-white" : "text-white/50 hover:text-white/80"}`}
                  >
                    <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
    </section>
  );
}
