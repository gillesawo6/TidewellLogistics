"use client";

import { useEffect, useRef, useState } from "react";
import { Photo } from "@/components/ui/Photo";

/**
 * The hero's footage: a short, silent, looping film over its own poster frame.
 *
 * - The poster is a normal priority image, so the first paint never waits on video.
 * - The film only loads when it is worth it: not with reduced motion, Save-Data or a 2G connection.
 * - It pauses off screen. There is no on-screen pause button (removed at the client's request); visitors who
 *   ask their system for reduced motion get the still poster instead of the film.
 * - On scroll the film drifts slower than the page and the headline lifts away: transform and opacity only.
 * - On small or touch screens the fade pauses while the tracking box ([data-hero-track]) has focus.
 */
export function HeroFilm({ poster, alt, webm, mp4 }: { poster: string; alt: string; webm: string; mp4: string }) {
  const media = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const slow = !!conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType ?? ""));
    if (!reduce && !slow) setEnabled(true);
  }, []);

  // Play while on screen.
  useEffect(() => {
    const v = video.current;
    if (!enabled || !v) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    });
    io.observe(v);
    return () => io.disconnect();
  }, [enabled]);

  // Parallax: the film drifts at 30% of the scroll and settles a touch larger; the copy lifts and fades.
  useEffect(() => {
    const m = media.current;
    const section = m?.closest("section");
    if (!m || !section || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const copy = section.querySelector<HTMLElement>("[data-hero-copy]");
    const track = section.querySelector<HTMLElement>("[data-hero-track]");
    // Phones, tablets and touch screens: while someone is typing a tracking number, the scroll fade must not
    // hide the box they are using. Desktop keeps the fade exactly as it was.
    const small = window.matchMedia("(max-width: 1023px), (pointer: coarse)");
    let typing = false;
    let raf = 0;
    let settle: ReturnType<typeof setTimeout> | undefined;
    /** Ease opacity only when the override switches on or off; scroll-driven changes stay instant. */
    const ease = () => {
      if (!copy) return;
      copy.style.transition = "opacity 240ms var(--ease-out)";
      clearTimeout(settle);
      settle = setTimeout(() => { copy.style.transition = ""; }, 260);
    };
    const setTyping = (v: boolean) => {
      if (v === typing) return;
      typing = v;
      ease();
      update();
    };
    // Focus moving from the input to the Track button is still "using the form"; decide after focus settles.
    const onFocusIn = (e: FocusEvent) => { if (small.matches && track?.contains(e.target as Node)) setTyping(true); };
    const onFocusOut = () => setTimeout(() => setTyping(!!track?.contains(document.activeElement)), 0);
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const y = Math.min(window.scrollY, vh);
      const t = y / vh;
      m.style.transform = `translate3d(0, ${(y * 0.3).toFixed(1)}px, 0) scale(${(1 + t * 0.06).toFixed(4)})`;
      if (copy) {
        copy.style.transform = `translate3d(0, ${(y * -0.08).toFixed(1)}px, 0)`;
        // Final opacity: 1 while the tracking box is in use, otherwise the existing scroll-derived value.
        copy.style.opacity = typing ? "1" : String(Math.max(0, 1 - t * 1.4).toFixed(3));
      }
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    track?.addEventListener("focusin", onFocusIn);
    track?.addEventListener("focusout", onFocusOut);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      track?.removeEventListener("focusin", onFocusIn);
      track?.removeEventListener("focusout", onFocusOut);
      cancelAnimationFrame(raf);
      clearTimeout(settle);
    };
  }, []);

  return (
    <>
      <div ref={media} aria-hidden className="hero-media layer absolute inset-0 origin-bottom will-change-transform">
        <Photo src={poster} alt={alt} decorative fill priority sizes="100vw" className="hero-photo" />
        {enabled && (
          <video
            ref={video}
            className="absolute inset-0 h-full w-full object-cover"
            muted
            loop
            playsInline
            autoPlay
            preload="auto"
            poster={poster}
            data-playing={playing}
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          >
            <source src={webm} type="video/webm" />
            <source src={mp4} type="video/mp4" />
          </video>
        )}
      </div>
    </>
  );
}
