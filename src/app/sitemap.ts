import type { MetadataRoute } from "next";
import { getServices } from "@/lib/server/content";
import { siteUrl } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const services = await getServices();
  const fixed = ["", "/services", "/solutions", "/about", "/track", "/quote", "/contact", "/legal/privacy", "/legal/terms", "/credits"];
  return [
    ...fixed.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...services.map((s) => ({ url: `${base}/services/${s.slug}`, lastModified: s.updatedAt, changeFrequency: "monthly" as const, priority: 0.8 })),
  ];
}
