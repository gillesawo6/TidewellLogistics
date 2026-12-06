import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import { getService, getServices } from "@/lib/server/content";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = await getService((await params).slug);
  if (!s) return {};
  return { title: s.title, description: s.summary, alternates: { canonical: `/services/${s.slug}` }, openGraph: { images: [s.image] } };
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [s, all] = await Promise.all([getService(slug), getServices()]);
  if (!s) notFound();
  const related = all.filter((x) => x.slug !== s.slug).slice(0, 3);
  return (
    <>
      <section className="relative isolate flex min-h-[78svh] items-end overflow-hidden bg-night text-white lg:min-h-[88svh]">
        <div className="absolute inset-0 -z-10">
          <Photo src={s.image} alt={s.imageAlt} fill priority sizes="100vw" className="hero-photo" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(11_18_32/0.45),rgb(11_18_32/0.05)_30%,rgb(11_18_32/0.55)_60%,rgb(11_18_32/0.92))]" />
        </div>
        <div className="wrap pb-14 pt-12 lg:pt-40">
          <nav aria-label="Breadcrumb" className="enter enter-1 t-tag text-white/75">
            <Link href="/services" className="link-u">Services</Link> <span aria-hidden>/</span> <span className="text-white">{s.title}</span>
          </nav>
          <h1 className="t-mega mt-6 max-w-[14ch] !text-white"><span className="line"><span>{s.title}</span></span></h1>
          <p className="enter enter-3 mt-5 max-w-xl text-lg leading-relaxed text-white/80">{s.summary}</p>
          <div className="enter enter-4 mt-8 flex flex-wrap gap-3">
            <Link href={`/quote${s.mode ? `?mode=${s.mode}` : ""}`} className="btn btn-accent btn-lg">
              Get a {s.title.toLowerCase()} quote <ArrowRight aria-hidden className="arrow size-4" />
            </Link>
            <Link href="/contact" className="btn btn-glass btn-lg">Ask a question</Link>
          </div>
        </div>
      </section>

      <section className="wrap grid gap-14 py-24 lg:grid-cols-[1.3fr_1fr] lg:gap-24">
        <div>
          <h2 className="t-h2">How we handle it</h2>
          <p className="t-lead mt-6 whitespace-pre-line">{s.body}</p>
          <ul className="mt-10 space-y-4">
            {s.benefits.map((b) => (
              <li key={b} className="flex gap-3 text-[1.02rem]">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-ink text-white"><Check className="size-3.5" aria-hidden /></span>
                {b}
              </li>
            ))}
          </ul>
        </div>
        {/* The process as a ruled sequence; the hero already carries the primary action, so this ends on a quiet prompt. */}
        <div className="self-start lg:sticky lg:top-28">
          <h2 className="t-tag text-muted">The process</h2>
          <ol className="mt-5 border-t border-ink/80">
            {s.process.map((p, i) => (
              <li key={p} className="grid grid-cols-[2.5rem_1fr] items-baseline gap-3 border-b border-line py-4">
                <span className="t-tag text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span className="font-medium">{p}</span>
              </li>
            ))}
          </ol>
          <p className="t-small mt-6">Have the route, weight and dates?</p>
          <Link href={`/quote${s.mode ? `?mode=${s.mode}` : ""}`} className="group link-u mt-1 inline-flex min-h-11 items-center gap-2 font-semibold text-ink">
            Request a quote <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      <section className="border-t border-line py-20">
        <div className="wrap">
          <p className="t-tag text-muted">Often combined with</p>
          {/* Index rows, not cards: a thumbnail, the name set large, the summary, one arrow. */}
          <ul className="mt-6 border-t border-ink/80">
            {related.map((r) => (
              <li key={r.slug} className="border-b border-line">
                <Link href={`/services/${r.slug}`} className="group grid grid-cols-[5.5rem_1fr_auto] items-center gap-5 py-5 sm:grid-cols-[8rem_1fr_1fr_auto] sm:gap-8">
                  <div className="photo-frame aspect-[4/3] !rounded-[6px]">
                    <Photo src={r.image} alt="" decorative frame={4 / 3} sizes="128px" />
                  </div>
                  <span className="text-[clamp(1.25rem,2.2vw,1.9rem)] font-semibold leading-tight tracking-[-0.035em]">{r.title}</span>
                  <span className="t-small hidden max-w-[44ch] sm:block">{r.summary}</span>
                  <ArrowUpRight aria-hidden className="size-5 text-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
