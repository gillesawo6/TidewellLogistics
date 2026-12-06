import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/site/PageHeader";
import { Markdown } from "@/components/ui/Markdown";
import { getLegal } from "@/lib/server/content";
import { fmtDate } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const l = await getLegal((await params).slug);
  return l ? { title: l.title, alternates: { canonical: `/legal/${l.slug}` } } : {};
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const l = await getLegal((await params).slug);
  if (!l) notFound();
  return (
    <>
      <PageHeader eyebrow="Legal" title={l.title} lead={l.updatedAt ? `Last updated ${fmtDate(l.updatedAt)}` : undefined} />
      <article className="wrap max-w-3xl pb-28">
        <Markdown source={l.body} />
      </article>
    </>
  );
}
