import type { Metadata } from "next";
import { PageHeader } from "@/components/site/PageHeader";
import { Photo } from "@/components/ui/Photo";
import credits from "@/lib/photo-credits.json";

export const metadata: Metadata = {
  title: "Photo and map credits",
  description: "Sources and licences for the photographs and maps used on this site.",
};

const fileName = (page: string) => decodeURIComponent(page.split("File:")[1] ?? "").replace(/\.[a-z]+$/i, "").replace(/_/g, " ");

export default function CreditsPage() {
  return (
    <>
      <PageHeader eyebrow="Credits" title="Photo and map credits" lead="The photographs and film on this site come from Wikimedia Commons, used under the licence each author chose. Maps use OpenStreetMap data." />
      <section className="wrap pb-24">
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {credits.map((c) => (
            <li key={c.slug} className="card overflow-hidden">
              <div className="photo-frame aspect-[3/2] !rounded-none">
                <Photo src={`/photos/${c.slug}.jpg`} alt={fileName(c.page)} frame={3 / 2} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" />
              </div>
              <div className="p-5 text-sm">
                <p className="font-semibold text-ink">{fileName(c.page)}</p>
                <p className="mt-1 text-ink-2">
                  By {c.by.replace(/<[^>]+>/g, "")},{" "}
                  {c.licenceUrl ? (
                    <a className="link-u" href={c.licenceUrl} rel="noopener noreferrer license" target="_blank">
                      {c.licence}
                    </a>
                  ) : (
                    c.licence
                  )}
                </p>
                <a className="link-u mt-2 inline-flex min-h-11 items-center text-ink" href={c.page} rel="noopener noreferrer" target="_blank">
                  Source on Wikimedia Commons
                </a>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-16 max-w-2xl">
          <h2 className="t-h3">Maps and routing</h2>
          <p className="t-body mt-3">
            Map data © OpenStreetMap contributors, available under the Open Database Licence. Base map style © CARTO. Road routes from the OSRM project; place search by Nominatim.
          </p>
        </div>
      </section>
    </>
  );
}
