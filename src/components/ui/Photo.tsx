import Image from "next/image";
import credits from "@/lib/photo-credits.json";

const DIMS = new Map(credits.map((c) => [`/photos/${c.slug}.jpg`, { w: c.width, h: c.height }]));

/**
 * next/image wrapper for the local photo set: real dimensions, responsive sizes, lazy by default.
 *
 * `frame` is the shape the photo is cropped to (width / height). A landscape photo cropped into a
 * tall frame is shown wider than its box, so the requested widths are scaled up to match and
 * the browser never upsamples a too-small file.
 */
export function Photo({
  src, alt, sizes = "(max-width: 768px) 100vw, 50vw", priority, className = "", fill, position, frame, decorative,
}: {
  src: string;
  alt: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  fill?: boolean;
  position?: string;
  frame?: number;
  decorative?: boolean;
}) {
  const d = DIMS.get(src) ?? { w: 1600, h: 1067 };
  const grow = frame ? Math.max(1, d.w / d.h / frame) : 1;
  const sz = grow > 1 ? sizes.replace(/(\d+(?:\.\d+)?)vw/g, (_, n) => `${Math.ceil(Number(n) * grow)}vw`) : sizes;
  const style = position ? { objectPosition: position } : undefined;
  const hidden = decorative ? ({ "aria-hidden": true } as const) : {};
  if (fill) {
    return <Image src={src} alt={decorative ? "" : alt} fill sizes={sz} priority={priority} className={`object-cover ${className}`} style={style} {...hidden} />;
  }
  return <Image src={src} alt={decorative ? "" : alt} width={d.w} height={d.h} sizes={sz} priority={priority} className={`h-full w-full object-cover ${className}`} style={style} {...hidden} />;
}
