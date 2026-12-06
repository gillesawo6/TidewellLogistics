import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/login", "/access-denied", "/api", "/quote/view"] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
