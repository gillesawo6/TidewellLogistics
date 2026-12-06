import { Words } from "@/components/motion/Words";
import { Photo } from "@/components/ui/Photo";

/**
 * Inner-page header: the mono eyebrow, a large headline that rises word by word, the lead, and optionally
 * a full-bleed photograph that opens like an aperture as it arrives.
 */
export function PageHeader({
  eyebrow, title, lead, children, photo,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  children?: React.ReactNode;
  photo?: { src: string; alt: string; position?: string };
}) {
  return (
    <header className={`wrap pt-12 sm:pt-16 lg:pt-44 ${photo ? "pb-0" : "pb-12 sm:pb-16"}`}>
      <div className="grid gap-x-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8">
          {eyebrow && <p className="enter enter-1 t-tag text-muted">{eyebrow}</p>}
          <h1 data-reveal className="mt-5 max-w-[18ch] text-[clamp(2.5rem,5.6vw,5.25rem)] font-semibold leading-[0.98] tracking-[-0.048em]">
            {typeof title === "string" ? <Words text={title} /> : title}
          </h1>
        </div>
        {lead && <p className="enter enter-3 t-lead mt-6 max-w-xl lg:col-span-4 lg:mt-0 lg:pb-2">{lead}</p>}
      </div>
      {children && <div className="enter enter-4 mt-8">{children}</div>}
      {photo && (
        <div className="relative mx-[calc(50%_-_50vw)] mt-12 aspect-[4/3] overflow-hidden sm:aspect-[16/9] lg:mt-16 lg:aspect-[21/8]" data-reveal="clip">
          <Photo src={photo.src} alt={photo.alt} fill priority sizes="100vw" position={photo.position} />
        </div>
      )}
    </header>
  );
}
