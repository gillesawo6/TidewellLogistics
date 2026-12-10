"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Building2, ChevronDown, Menu, Package, Plane, Route, Ship, Stamp, Truck, Warehouse, X, type LucideIcon } from "lucide-react";
import { Logo } from "./Logo";

type NavService = { slug: string; title: string; summary: string; mode?: string | null };

/** One line icon per service, so the menu can be scanned by shape as well as by name. */
const ICON: Record<string, LucideIcon> = {
  air: Plane,
  sea: Ship,
  road: Truck,
  express: Package,
  "customs-clearance": Stamp,
  warehousing: Warehouse,
  "freight-forwarding": Route,
  "business-logistics": Building2,
};
const iconFor = (s: NavService) => ICON[s.mode ?? s.slug] ?? Package;

const PRIMARY = [
  { href: "/track", label: "Track" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function Nav({ companyName, services, signedIn, isStaff }: { companyName: string; services: NavService[]; signedIn: boolean; isStaff: boolean }) {
  const pathname = usePathname();
  const [overDark, setOverDark] = useState(false);
  const [tucked, setTucked] = useState(false);
  const [menu, setMenu] = useState<null | "services">(null);
  const [mobile, setMobile] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Scrolled past the top: switch to glass. Scrolling down tucks the bar away so it never sits on a line of
    // text; any scroll up brings it straight back.
    // The bar turns light while it sits over a dark, photographic section ([data-nav-dark]).
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      const probe = 40;
      setOverDark(
        Array.from(document.querySelectorAll<HTMLElement>("[data-nav-dark]")).some((el) => {
          const r = el.getBoundingClientRect();
          return r.top <= probe && r.bottom > probe;
        }),
      );
      if (Math.abs(y - last) > 6) {
        setTucked(y > last && y > 160);
        last = y;
      }
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [pathname]);

  useEffect(() => {
    setMenu(null);
    setMobile(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobile(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobile]);

  // Light (white) only applies on desktop over the home hero; phones always get the opaque band.
  const light = overDark && !mobile;
  const hide = tucked && !menu && !mobile;
  const modes = services.filter((x) => x.mode);
  const others = services.filter((x) => !x.mode);
  const active = (href: string) => pathname === href || pathname.startsWith(href + "/");

  const openMenu = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setMenu("services");
  };
  const scheduleClose = () => {
    closeTimer.current = setTimeout(() => setMenu(null), 140);
  };

  return (
    <header
      data-light={light}
      className={`nav sticky top-0 z-50 border-b border-line bg-ground/95 backdrop-blur-xl transition-[translate] duration-300 ease-[var(--ease-out)] lg:pointer-events-none lg:fixed lg:inset-x-0 lg:border-0 lg:bg-transparent lg:pt-3 lg:backdrop-blur-none ${
        hide && !mobile ? "-translate-y-[130%]" : ""
      } ${mobile ? "max-lg:bg-ground max-lg:[backdrop-filter:none]" : ""}`}
    >
      {/* Mobile menu open: the bar gets its own frosted surface. It sits above the sheet (-z-10) and below the
          logo and close button, so menu items scroll underneath it instead of showing through. It is a sibling of
          the sheet, so its backdrop-filter can't become the fixed sheet's containing block. */}
      <span aria-hidden className={`mobile-bar-surface pointer-events-none absolute inset-0 -z-[5] transition-opacity duration-300 lg:hidden ${mobile ? "opacity-100" : "opacity-0"}`} />
      <div className="wrap relative">
        <a className="skip-link pointer-events-auto" href="#main">
          Skip to content
        </a>
        <nav
          aria-label="Main"
          className={`pointer-events-auto relative flex h-[var(--nav-h)] items-center justify-between gap-4 transition-[background-color,box-shadow,backdrop-filter] duration-300 lg:-ml-4 lg:-mr-2 lg:rounded-full lg:pl-4 lg:pr-2 nav-pill`}
          onKeyDown={(e) => e.key === "Escape" && setMenu(null)}
        >
          <Logo name={companyName} tone={light ? "light-desktop" : "ink"} />

          <ul className="hidden items-center gap-1 lg:flex">
            <li className="relative" onPointerEnter={openMenu} onPointerLeave={scheduleClose}>
              <button
                type="button"
                aria-expanded={menu === "services"}
                aria-controls="services-menu"
                onClick={() => setMenu(menu ? null : "services")}
                className={`inline-flex min-h-11 items-center gap-1 rounded-full px-3.5 text-[0.93rem] font-medium transition-colors ${
                  light ? "text-white/90 hover:bg-white/10 hover:text-white" : "text-ink-2 hover:bg-ink/[0.05] hover:text-ink"
                } ${active("/services") || active("/solutions") ? (light ? "text-white" : "text-ink") : ""}`}
              >
                Services
                <ChevronDown aria-hidden className={`size-4 transition-transform duration-200 ${menu ? "rotate-180" : ""}`} />
              </button>
              <div
                id="services-menu"
                hidden={menu !== "services"}
                className="absolute left-1/2 top-full w-[min(940px,92vw)] -translate-x-[38%] pt-3"
              >
                <div className="glass-menu origin-top animate-[menu_200ms_var(--ease-out)] rounded-[24px] p-2.5">
                  <div className="grid grid-cols-[1fr_1fr_15rem] gap-2.5">
                    {[
                      { label: "Freight", items: modes },
                      { label: "Around the freight", items: others },
                    ].map((g) => (
                      <div key={g.label} className="p-2">
                        <p className="t-tag px-2.5 pb-2 pt-1.5 text-muted">{g.label}</p>
                        <ul>
                          {g.items.map((s) => {
                            const Icon = iconFor(s);
                            return (
                              <li key={s.slug}>
                                <Link href={`/services/${s.slug}`} className="group flex gap-3.5 rounded-2xl p-2.5 transition-colors duration-150 hover:bg-white/90 hover:shadow-[0_1px_2px_rgb(14_23_38/0.06),0_0_0_1px_rgb(14_23_38/0.05)]">
                                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink/[0.05] text-ink transition-colors duration-150 group-hover:bg-accent group-hover:text-white">
                                    <Icon aria-hidden className="size-[18px]" strokeWidth={1.75} />
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block text-[0.93rem] font-semibold tracking-[-0.01em] text-ink">{s.title}</span>
                                    <span className="mt-0.5 line-clamp-2 block text-[0.8rem] leading-snug text-muted">{s.summary}</span>
                                  </span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                    <Link href="/solutions" className="group relative isolate flex min-h-full flex-col justify-end overflow-hidden rounded-[18px] bg-night p-5 text-white">
                      <Image src="/photos/felixstowe-port.jpg" alt="" fill sizes="240px" className="-z-10 object-cover opacity-80 transition-transform duration-700 ease-[var(--ease-out)] group-hover:scale-[1.04]" />
                      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgb(11_18_32/0.9),rgb(11_18_32/0.15)_70%)]" />
                      <span className="t-tag text-white/75">Regular volume</span>
                      <span className="mt-2 text-lg font-semibold leading-tight tracking-[-0.02em]">Shipping solutions for importers, exporters and projects</span>
                      <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#f0b392]">
                        See solutions <ArrowUpRight aria-hidden className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-6 rounded-2xl bg-ink/[0.045] px-4 py-2">
                    <span className="text-sm text-ink-2">One coordinator from quotation to proof of delivery.</span>
                    <span className="flex items-center gap-5">
                      <Link href="/track" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink-2 hover:text-ink">Track a shipment</Link>
                      <Link href="/services" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink">
                        All services <ArrowRight aria-hidden className="size-4" />
                      </Link>
                    </span>
                  </div>
                </div>
              </div>
            </li>
            {PRIMARY.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={active(l.href) ? "page" : undefined}
                  className={`relative inline-flex min-h-11 items-center rounded-full px-3.5 text-[0.93rem] font-medium transition-colors ${
                    light ? "text-white/90 hover:bg-white/10 hover:text-white" : "text-ink-2 hover:bg-ink/[0.05] hover:text-ink"
                  } ${active(l.href) ? (light ? "text-white" : "text-ink") : ""}`}
                >
                  {l.label}
                  {active(l.href) && <span aria-hidden className="absolute inset-x-3.5 bottom-2 h-px bg-current" />}
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-1.5">
            {/* Staff only: the public site has no accounts, so signing in lives in the footer. */}
            {signedIn && isStaff && (
              <Link
                href="/admin"
                className={`hidden min-h-11 items-center rounded-full px-3.5 text-[0.93rem] font-medium sm:inline-flex ${light ? "text-ink-2 lg:text-white/90 lg:hover:text-white" : "text-ink-2 hover:text-ink"}`}
              >
                Admin
              </Link>
            )}
            <Link href="/quote" className="btn btn-accent hidden sm:inline-flex">
              Request a quote
            </Link>
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-full text-ink lg:hidden"
              aria-expanded={mobile}
              aria-controls="mobile-menu"
              aria-label={mobile ? "Close menu" : "Open menu"}
              onClick={() => setMobile((v) => !v)}
            >
              {mobile ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </nav>
      </div>

      {/* Mobile sheet: slides down from the bar it belongs to and leaves the same way. */}
      <div
        id="mobile-menu"
        className={`pointer-events-auto fixed inset-x-0 bottom-0 top-0 -z-10 overflow-y-auto bg-ground px-[var(--gutter)] pb-10 pt-[calc(var(--nav-h)+28px)] transition-[opacity,transform] duration-300 ease-[var(--ease-drawer)] lg:hidden ${
          mobile ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-3 opacity-0"
        }`}
        aria-hidden={!mobile}
        inert={!mobile}
      >
        {[
          { label: "Freight", items: modes },
          { label: "Around the freight", items: others },
        ].map((g) => (
          <div key={g.label} className="mb-6">
            <p className="t-tag mb-3 text-muted">{g.label}</p>
            <ul className="grid grid-cols-2 gap-2">
              {g.items.map((s) => {
                const Icon = iconFor(s);
                return (
                  <li key={s.slug}>
                    <Link href={`/services/${s.slug}`} className="flex min-h-[76px] flex-col justify-between gap-2 rounded-2xl bg-surface p-3.5 shadow-[0_0_0_1px_var(--color-line)] active:scale-[0.98] transition-transform">
                      <Icon aria-hidden className="size-5 text-accent" strokeWidth={1.75} />
                      <span className="text-[0.95rem] font-semibold leading-tight tracking-[-0.01em]">{s.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <ul className="mb-8 divide-y divide-line border-y border-line">
          {[{ href: "/solutions", label: "Shipping solutions" }, ...PRIMARY.map((l) => (l.href === "/track" ? { ...l, label: "Track a shipment" } : l)), ...(signedIn && isStaff ? [{ href: "/admin", label: "Admin" }] : [])].map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={active(l.href) ? "page" : undefined} className="flex min-h-14 items-center justify-between text-2xl font-semibold tracking-[-0.03em] aria-[current=page]:text-accent">
                {l.label}
                <ArrowRight aria-hidden className="size-5 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
        {/* The two actions stay in reach of the thumb while the list scrolls (sticky: a fixed bar would be held by the sheet's transform). */}
        <div className="sticky bottom-0 -mx-[var(--gutter)] -mb-10 grid grid-cols-2 gap-2 border-t border-line bg-ground px-[var(--gutter)] pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
          <Link href="/track" className="btn btn-secondary btn-lg">Track</Link>
          <Link href="/quote" className="btn btn-accent btn-lg">Request a quote</Link>
        </div>
      </div>
    </header>
  );
}
