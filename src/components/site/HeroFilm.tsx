"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Photo } from "@/components/ui/Photo";

/**
 * The hero's footage: a short, silent, looping film over its own poster frame.
 *
 * - The poster is a normal priority image, so the first paint never waits on video.
 * - The film only loads when it is worth it: not with reduced motion, Save-Data or a 2G connection.
 * - It pauses off screen and has a visible pause control (moving content longer than 5 s, WCAG 2.2.2).
 * - On scroll the film drifts slower than the page and the headline lifts away: transform and opacity only.
 */
export function HeroFilm({ poster, alt, webm, mp4 }: { poster: string; alt: string; webm: string; mp4: string }) {
  const media = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [playing, setPlaying] = useState(false);
  const userPaused = useRef(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const slow = !!conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType ?? ""));
    if (!reduce && !slow) setEnabled(true);
  }, []);

  // Play while on screen, unless the visitor paused it.
  useEffect(() => {
    const v = video.current;
    if (!enabled || !v) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !userPaused.current) v.play().catch(() => {});
      else if (!e.isIntersecting) v.pause();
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
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const y = Math.min(window.scrollY, vh);
      const t = y / vh;
      m.style.transform = `translate3d(0, ${(y * 0.3).toFixed(1)}px, 0) scale(${(1 + t * 0.06).toFixed(4)})`;
      if (copy) {
        copy.style.transform = `translate3d(0, ${(y * -0.08).toFixed(1)}px, 0)`;
        copy.style.opacity = String(Math.max(0, 1 - t * 1.4).toFixed(3));
      }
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

  function toggle() {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      userPaused.current = false;
      v.play().catch(() => {});
    } else {
      userPaused.current = true;
      v.pause();
    }
  }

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
      {enabled && (
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause background film" : "Play background film"}
          className="btn-glass absolute right-[max(var(--gutter),calc((100vw-1200px)/2))] top-4 z-[2] grid size-11 place-items-center rounded-full transition-transform active:scale-95 lg:top-[104px]"
        >
          {playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
        </button>
      )}
    </>
  );
}
