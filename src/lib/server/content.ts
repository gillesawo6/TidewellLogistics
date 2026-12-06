import "server-only";
import { adminDb, isFirebaseConfigured } from "@/lib/firebase/admin";
import { DEFAULT_LEGAL, DEFAULT_SERVICES, DEFAULT_SETTINGS } from "@/lib/defaults";
import type { Faq, LegalPage, Service, SiteSettings, Testimonial } from "@/lib/domain";

/** Short in-process cache for public content. Admin writes call invalidateContent(). */
const TTL = 30_000;
const store = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await load();
  store.set(key, { at: Date.now(), value });
  return value;
}
export function invalidateContent() {
  store.clear();
}

export async function getSettings(): Promise<SiteSettings> {
  if (!isFirebaseConfigured()) return DEFAULT_SETTINGS;
  return cached("settings", async () => {
    try {
      const snap = await adminDb().collection("content").doc("settings").get();
      return { ...DEFAULT_SETTINGS, ...(snap.exists ? (snap.data() as Partial<SiteSettings>) : {}) };
    } catch (e) {
      console.error("[content] settings", e);
      return DEFAULT_SETTINGS;
    }
  });
}

export async function getServices(opts: { includeDrafts?: boolean } = {}): Promise<Service[]> {
  const all = !isFirebaseConfigured()
    ? DEFAULT_SERVICES
    : await cached("services", async () => {
        try {
          const snap = await adminDb().collection("services").orderBy("order").get();
          return snap.empty ? DEFAULT_SERVICES : snap.docs.map((d) => ({ slug: d.id, ...d.data() }) as Service);
        } catch (e) {
          console.error("[content] services", e);
          return DEFAULT_SERVICES;
        }
      });
  return opts.includeDrafts ? all : all.filter((s) => s.published);
}

export async function getService(slug: string) {
  return (await getServices()).find((s) => s.slug === slug) ?? null;
}

export async function getFaqs(): Promise<Faq[]> {
  if (!isFirebaseConfigured()) return [];
  return cached("faqs", async () => {
    try {
      const snap = await adminDb().collection("faqs").orderBy("order").get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Faq);
    } catch {
      return [];
    }
  });
}

export async function getTestimonials(opts: { includeDrafts?: boolean } = {}): Promise<Testimonial[]> {
  if (!isFirebaseConfigured()) return [];
  const all = await cached("testimonials", async () => {
    try {
      const snap = await adminDb().collection("testimonials").get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Testimonial);
    } catch {
      return [];
    }
  });
  return opts.includeDrafts ? all : all.filter((t) => t.published);
}

export async function getLegal(slug: string): Promise<LegalPage | null> {
  const fallback = DEFAULT_LEGAL.find((l) => l.slug === slug) ?? null;
  if (!isFirebaseConfigured()) return fallback;
  return cached(`legal:${slug}`, async () => {
    try {
      const snap = await adminDb().collection("legal").doc(slug).get();
      return snap.exists ? ({ slug, ...snap.data() } as LegalPage) : fallback;
    } catch {
      return fallback;
    }
  });
}

export async function getAllLegal(): Promise<LegalPage[]> {
  return Promise.all(DEFAULT_LEGAL.map((l) => getLegal(l.slug))).then((a) => a.filter(Boolean) as LegalPage[]);
}
