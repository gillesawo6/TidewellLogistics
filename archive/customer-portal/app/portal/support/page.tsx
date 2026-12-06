import { PageTitle } from "@/components/app/AppShell";
import { ContactForm } from "@/components/forms/ContactForm";
import { requireUser } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/content";
import { waLink } from "@/lib/site";

export const metadata = { title: "Support" };

export default async function Support() {
  const s = await requireUser();
  const settings = await getSettings();
  return (
    <>
      <PageTitle title="Support" lead="Write to the team. Include your tracking number or quote reference if it's about one." />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-[1.4fr_1fr]">
        <ContactForm defaults={{ name: s.profile.name, email: s.email }} />
        <aside className="card h-fit space-y-4 p-6 text-sm">
          {settings.emails.map((e) => (
            <p key={e.address}><span className="block text-muted">{e.label}</span><a className="link-u font-medium" href={`mailto:${e.address}`}>{e.address}</a></p>
          ))}
          {settings.phones.map((p) => (
            <p key={p.number}><span className="block text-muted">{p.label}</span><a className="link-u font-medium" href={`tel:${p.number.replace(/\s/g, "")}`}>{p.number}</a></p>
          ))}
          {settings.whatsapp.enabled && settings.whatsapp.number && (
            <a className="btn btn-secondary w-full" href={waLink(settings.whatsapp.number, settings.whatsapp.message)} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a>
          )}
        </aside>
      </div>
    </>
  );
}
