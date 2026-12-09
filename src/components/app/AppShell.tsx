"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Menu, X, LayoutDashboard, Package, Map as MapIcon, FileText, Inbox, Users, Send, Receipt, Layers, PanelsTopLeft,
  ShieldCheck, ScrollText, KeyRound, Circle, type LucideIcon,
} from "lucide-react";

/** Icon names a server layout can pass (components can't cross the server/client boundary). */
const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, shipments: Package, map: MapIcon, quotes: FileText, enquiries: Inbox, customers: Users,
  emails: Send, rates: Receipt, services: Layers, content: PanelsTopLeft, staff: ShieldCheck, audit: ScrollText, account: KeyRound,
};
import { LogoMark } from "@/components/site/Logo";
import { SignOutButton } from "@/components/forms/AuthForms";

export type NavItem = { href: string; label: string; badge?: number; exact?: boolean; group?: string; icon?: string };

/** Shared shell for the customer portal and the admin: frosted sidebar on desktop, sheet on mobile. */
export function AppShell({
  area, companyName, items, user, children, footerLink,
}: {
  area: string;
  companyName: string;
  items: NavItem[];
  user: { name: string; email: string; role: string };
  children: React.ReactNode;
  footerLink?: { href: string; label: string };
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const isActive = (i: NavItem) => (i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(i.href + "/"));

  const nav = (
    <nav aria-label={area} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ul className="space-y-0.5">
        {items.map((i, idx) => {
          const on = isActive(i);
          const heading = i.group && i.group !== items[idx - 1]?.group;
          const Icon = (i.icon && ICONS[i.icon]) || Circle;
          return (
            <li key={i.href}>
              {/* Category heading: smaller, lighter, wide tracking, muted; not a link. */}
              {heading && <p className={`px-3 pb-1.5 text-[0.62rem] font-medium uppercase tracking-[0.16em] text-muted/80 ${idx ? "pt-5" : "pt-1"}`}>{i.group}</p>}
              <Link
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-[0.78rem] font-semibold uppercase tracking-[0.045em] transition-colors ${on ? "bg-ink text-white" : "text-ink-2 hover:bg-ink/[0.05] hover:text-ink"}`}
              >
                <Icon aria-hidden className={`size-[18px] shrink-0 ${on ? "text-white" : "text-ink-2/70"}`} strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate">{i.label}</span>
                {!!i.badge && <span className={`t-num rounded-full px-2 py-0.5 text-xs font-semibold tracking-normal ${on ? "bg-white/20 text-white" : "bg-accent text-white"}`}>{i.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto space-y-3 border-t border-line pt-4">
        <div className="px-3">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
          <p className="mt-1 text-xs text-muted">{user.role}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {footerLink && (
            <Link href={footerLink.href} className="btn btn-ghost btn-sm">
              {footerLink.label}
            </Link>
          )}
          <SignOutButton />
        </div>
      </div>
    </nav>
  );

  return (
    <div className="app-shell min-h-[100svh] lg:grid lg:grid-cols-[264px_1fr]">
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sticky top-0 hidden h-[100svh] flex-col gap-6 border-r border-line bg-[#efebe2] p-4 lg:flex">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 px-2">
          <span className="text-ink"><LogoMark className="size-7" /></span>
          <span className="font-semibold tracking-[-0.02em]">{companyName.split(" ")[0]}</span>
          <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-xs font-medium text-ink-2">{area}</span>
        </Link>
        {nav}
      </aside>

      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-ground/80 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/" className="flex min-h-11 items-center gap-2">
          <span className="text-ink"><LogoMark className="size-7" /></span>
          <span className="text-sm font-semibold">{area}</span>
        </Link>
        <button className="grid size-11 place-items-center rounded-full" aria-expanded={open} aria-controls="app-nav" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      <div
        id="app-nav"
        inert={!open}
        className={`fixed inset-x-0 bottom-0 top-14 z-30 flex flex-col overflow-y-auto bg-ground p-4 transition-[opacity,transform] duration-300 ease-[var(--ease-drawer)] lg:hidden ${open ? "opacity-100" : "pointer-events-none -translate-y-2 opacity-0"}`}
      >
        {nav}
      </div>

      <main id="main" className="min-w-0 px-4 pb-24 pt-8 sm:px-8 lg:px-12 lg:pt-12">
        {children}
      </main>
    </div>
  );
}

export function PageTitle({ title, lead, actions }: { title: string; lead?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="text-[clamp(1.7rem,3vw,2.4rem)] font-semibold leading-tight tracking-[-0.035em]">{title}</h1>
        {lead && <p className="t-body mt-1.5">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-start gap-3 p-8">
      <p className="font-semibold">{title}</p>
      {body && <p className="t-body text-[0.95rem]">{body}</p>}
      {action}
    </div>
  );
}

export function Stat({ label, value, href }: { label: string; value: number | string; href?: string }) {
  const inner = (
    <>
      <p className="t-small">{label}</p>
      <p className="t-num mt-2 text-[2.2rem] font-semibold leading-none tracking-[-0.04em]">{value}</p>
    </>
  );
  return href ? (
    <Link href={href} className="card card-link block p-5">
      {inner}
    </Link>
  ) : (
    <div className="card p-5">{inner}</div>
  );
}
