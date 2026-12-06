import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/AppShell";
import { requireStaffPage } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/content";
import { TEMPLATES, type TemplateName } from "@/lib/email/templates";
import { siteUrl } from "@/lib/site";

const SAMPLE = { name: "Recipient name", reference: "QT-2026-000001", route: "Birmingham, United Kingdom → Rotterdam, Netherlands", mode: "Sea freight", cargo: "4 × machine parts, 820 kg", link: "#", id: "preview", company: "Company", contact: "email · phone", total: "£2,480.00", validUntil: "1 Jan 2027", decision: "accepted", trackingNumber: "TW00000000000", statusLabel: "In transit", title: "Departed origin port", description: "", location: "Douala, Cameroon", destination: "Lagos, Nigeria", eta: "15 Jan 2027", category: "Quotes and pricing", message: "Message text", email: "person@example.com", phone: "" };

export default async function Preview({ params }: { params: Promise<{ template: string }> }) {
  await requireStaffPage("emails.view");
  const { template } = await params;
  if (!(template in TEMPLATES)) notFound();
  const r = TEMPLATES[template as TemplateName](await getSettings(), { ...SAMPLE, siteUrl: siteUrl() });
  return (
    <>
      <Link href="/admin/emails" className="link-u text-sm text-muted">← Email dispatch</Link>
      <div className="mt-3"><PageTitle title={r.subject} lead={<span className="t-mono">{template} · placeholder data</span>} /></div>
      <iframe title={`Preview of ${template}`} srcDoc={r.html} sandbox="" className="h-[760px] w-full max-w-3xl rounded-[var(--radius-lg)] bg-white shadow-[0_0_0_1px_var(--color-line)]" />
    </>
  );
}
