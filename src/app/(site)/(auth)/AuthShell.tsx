import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Photo } from "@/components/ui/Photo";

type Panel = {
  photo: string;
  alt: string;
  position?: string;
  eyebrow: string;
  statement: string;
  /** Short, true lines about what the account gives (numbered in the mono voice). */
  points: string[];
};

/**
 * Split screen for the two account doors (sign in, open an account): the form on the ground, and a tall
 * photograph panel that says what the account is for. The panel sits on the right for sign-in and on the
 * left for registration, so the two pages read as a pair rather than one template. On phones the panel
 * becomes a slim band above the form, so the fields stay within the first screen.
 */
export function AuthSplit({
  eyebrow, title, lead, panel, side = "right", children,
}: {
  eyebrow: string;
  title: string;
  lead?: string;
  panel: Panel;
  side?: "left" | "right";
  children: React.ReactNode;
}) {
  const left = side === "left";
  return (
    <section className="grid min-h-[100svh] lg:grid-cols-2">
      <div
        className={`flex flex-col px-[var(--gutter)] pb-16 pt-6 lg:justify-center lg:py-32 ${
          left
            ? "lg:order-2 lg:pl-20 lg:pr-[max(var(--gutter),calc((100vw-1200px)/2))]"
            : "lg:pl-[max(var(--gutter),calc((100vw-1200px)/2))] lg:pr-20"
        }`}
      >
        <div className="mx-auto w-full max-w-[440px] lg:mx-0">
          {/* Phones: a slim band of the same photograph, with the panel's eyebrow on it. */}
          <div className="relative mb-7 aspect-[16/6] overflow-hidden rounded-[16px] bg-night lg:hidden">
            <Photo src={panel.photo} alt="" decorative fill priority sizes="440px" position={panel.position} />
            <div aria-hidden className="absolute inset-0 bg-[linear-gradient(0deg,rgb(11_18_32/0.75),rgb(11_18_32/0.05)_70%)]" />
            <p className="t-tag absolute bottom-3.5 left-4 text-[0.7rem] text-white/90">{panel.eyebrow}</p>
          </div>

          <p className="enter enter-1 t-tag text-muted">{eyebrow}</p>
          <h1 className="enter enter-1 mt-3 text-[clamp(2.25rem,4vw,3.4rem)] font-semibold leading-[1] tracking-[-0.045em]">{title}</h1>
          {lead && <p className="enter enter-2 t-body mt-4 max-w-[40ch]">{lead}</p>}
          <div className="enter enter-3 mt-9">{children}</div>
        </div>
      </div>

      <aside
        aria-label={panel.eyebrow}
        className={`relative hidden lg:sticky lg:top-0 lg:block lg:h-[100svh] lg:self-start lg:pb-3 lg:pt-[92px] ${left ? "lg:order-1 lg:pl-3" : "lg:pr-3"}`}
      >
        <div className="relative isolate h-full overflow-hidden rounded-[24px] bg-night text-white" data-reveal="clip">
          <Photo src={panel.photo} alt={panel.alt} fill priority sizes="50vw" position={panel.position} className="-z-10" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgb(11_18_32/0.94)_0%,rgb(11_18_32/0.78)_42%,rgb(11_18_32/0.3)_68%,rgb(11_18_32/0)_88%)]" />
          <div className="absolute inset-x-0 bottom-0 p-10 xl:p-12">
            <p className="t-tag text-white/75">{panel.eyebrow}</p>
            <p className="mt-4 max-w-[17ch] text-[clamp(1.9rem,2.6vw,2.6rem)] font-semibold leading-[1.02] tracking-[-0.04em]">{panel.statement}</p>
            <ol className="mt-8 border-t border-white/25">
              {panel.points.map((p, i) => (
                <li key={p} className="grid grid-cols-[2.5rem_1fr] items-baseline border-b border-white/15 py-3 text-[0.95rem] text-white/90">
                  <span className="t-tag text-[0.7rem] text-[#f0b392]">{String(i + 1).padStart(2, "0")}</span>
                  {p}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </aside>
    </section>
  );
}

/**
 * Utility screens (reset a password, confirm an email): one narrow, centred column, no photograph. These are
 * moments of a task, not of the brand, so the page stays out of the way: an icon, the title, the one form.
 */
export function AuthUtility({
  icon, title, lead, back = { href: "/login", label: "Back to sign in" }, footnote, children,
}: {
  footnote?: React.ReactNode;
  icon: React.ReactNode;
  title: string;
  lead?: React.ReactNode;
  back?: { href: string; label: string } | null;
  children: React.ReactNode;
}) {
  return (
    <section className="wrap grid min-h-[100svh] place-items-center pb-20 pt-10 lg:pt-32">
      <div className="w-full max-w-[440px]">
        {back && (
          <Link href={back.href} className="group enter enter-1 -ml-1 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink-2 hover:text-ink">
            <ArrowLeft aria-hidden className="size-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
            {back.label}
          </Link>
        )}
        <div className="enter enter-1 panel-raised mt-8 grid size-14 place-items-center rounded-[16px] text-accent">{icon}</div>
        <h1 className="enter enter-2 mt-7 text-[clamp(2rem,3.4vw,2.75rem)] font-semibold leading-[1.02] tracking-[-0.04em]">{title}</h1>
        {lead && <div className="enter enter-2 t-body mt-4">{lead}</div>}
        <div className="enter enter-3 mt-9">{children}</div>
        <p className="enter enter-4 mt-12 border-t border-line pt-5 text-sm text-muted">
          {footnote ?? "Locked out, or think something is wrong? Ask your platform administrator."}
        </p>
      </div>
    </section>
  );
}
