import Link from "next/link";

export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="currentColor" />
      <path d="M14 40h36" stroke="var(--logo-line, #f4f1ea)" strokeWidth="4" strokeLinecap="round" />
      <path d="M20 47h24" stroke="var(--logo-line, #f4f1ea)" strokeOpacity=".5" strokeWidth="4" strokeLinecap="round" />
      <path d="M21 34a11 11 0 0 1 22 0z" fill="#b8532a" />
    </svg>
  );
}

export function Logo({ name, tone = "ink" }: { name: string; tone?: "ink" | "light" | "light-desktop" }) {
  const [first, ...rest] = name.split(" ");
  return (
    <Link href="/" className="group inline-flex min-h-11 items-center gap-2.5" aria-label={`${name} home`}>
      <span className={tone === "light" ? "text-white [--logo-line:#0e1726]" : tone === "light-desktop" ? "text-ink lg:text-white lg:[--logo-line:#0e1726]" : "text-ink"}>
        <LogoMark />
      </span>
      <span className={`text-[1.05rem] font-semibold tracking-[-0.02em] ${tone === "light" ? "text-white" : tone === "light-desktop" ? "text-ink lg:text-white" : "text-ink"}`}>
        {first}
        {rest.length > 0 && <span className="font-normal opacity-60"> {rest.join(" ")}</span>}
      </span>
    </Link>
  );
}
