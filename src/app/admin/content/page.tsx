import Link from "next/link";
import { PageTitle } from "@/components/app/AppShell";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { FaqEditor, LegalEditor, TestimonialEditor } from "@/components/admin/ContentLists";
import { requireStaffPage } from "@/lib/server/auth";
import { getAllLegal, getFaqs, getSettings, getTestimonials, invalidateContent } from "@/lib/server/content";

export const metadata = { title: "Website content" };

export default async function Content({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireStaffPage("content.manage");
  invalidateContent();
  const { tab = "settings" } = await searchParams;
  const tabs = [["settings", "Company and contact"], ["faqs", "FAQs"], ["testimonials", "Testimonials"], ["legal", "Legal pages"]];
  return (
    <>
      <PageTitle title="Website content" lead="Changes publish to the public site within seconds." />
      <nav aria-label="Content sections" className="mb-6 flex flex-wrap gap-2">
        {tabs.map(([k, l]) => <Link key={k} href={`/admin/content?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={`btn btn-sm ${tab === k ? "btn-primary" : "btn-secondary"}`}>{l}</Link>)}
      </nav>
      <div className="max-w-4xl">
        {tab === "settings" && <SettingsForm initial={await getSettings()} />}
        {tab === "faqs" && <section className="card p-6"><FaqEditor initial={await getFaqs()} /></section>}
        {tab === "testimonials" && <section className="card p-6"><TestimonialEditor initial={await getTestimonials({ includeDrafts: true })} /></section>}
        {tab === "legal" && <div className="space-y-6">{(await getAllLegal()).map((p) => <section key={p.slug} className="card p-6"><LegalEditor page={p} /></section>)}</div>}
      </div>
    </>
  );
}
