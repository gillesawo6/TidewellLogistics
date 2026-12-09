import Link from "next/link";
import { Nav } from "@/components/site/Nav";
import { Footer } from "@/components/site/Footer";
import { WhatsAppPill } from "@/components/site/WhatsAppPill";
import { RevealObserver } from "@/components/motion/RevealObserver";
import { getServices, getSettings } from "@/lib/server/content";
import { getSession } from "@/lib/server/auth";
import { isStaff } from "@/lib/rbac";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [settings, services, session] = await Promise.all([getSettings(), getServices(), getSession()]);
  return (
    <>
      {settings.announcement.enabled && settings.announcement.text && (
        <div className="relative z-[60] bg-ink px-4 py-2.5 text-center text-sm text-white/85 print:hidden">
          {settings.announcement.href ? (
            <Link href={settings.announcement.href} className="link-u">
              {settings.announcement.text}
            </Link>
          ) : (
            settings.announcement.text
          )}
        </div>
      )}
      <div className="print:hidden">
      <Nav
        companyName={settings.companyName}
        services={services.map(({ slug, title, summary, mode }) => ({ slug, title, summary, mode }))}
        signedIn={!!session}
        isStaff={isStaff(session?.profile.role)}
      />
      </div>
      <main id="main">{children}</main>
      <div className="print:hidden">
        <Footer settings={settings} services={services} />
        <WhatsAppPill {...settings.whatsapp} />
      </div>
      <RevealObserver />
    </>
  );
}
