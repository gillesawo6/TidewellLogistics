import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/AppShell";
import { ServiceForm } from "@/components/admin/ServiceForm";
import { requireStaffPage } from "@/lib/server/auth";
import { getServices } from "@/lib/server/content";
import credits from "@/lib/photo-credits.json";
import type { Service } from "@/lib/domain";

export default async function EditService({ params }: { params: Promise<{ slug: string }> }) {
  await requireStaffPage("content.manage");
  const { slug } = await params;
  const all = await getServices({ includeDrafts: true });
  const s: Service | undefined = slug === "new"
    ? { slug: "", title: "", summary: "", body: "", benefits: [], process: [], image: "/photos/terminal-cranes.jpg", imageAlt: "", mode: null, order: all.length + 1, published: false }
    : all.find((x) => x.slug === slug);
  if (!s) notFound();
  return (
    <>
      <Link href="/admin/services" className="link-u text-sm text-muted">← Services</Link>
      <div className="mt-3"><PageTitle title={slug === "new" ? "New service" : s.title} /></div>
      <ServiceForm service={s} original={slug === "new" ? "" : slug} photos={credits.map((c) => `/photos/${c.slug}.jpg`)} />
    </>
  );
}
