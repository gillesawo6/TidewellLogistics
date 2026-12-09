import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getSettings } from "@/lib/server/content";
import { siteUrl } from "@/lib/site";
import { Toaster } from "@/components/ui/toast";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: `${s.companyName} — Air, sea and road freight from the UK`, template: `%s · ${s.companyName}` },
    description: s.tagline,
    applicationName: s.companyName,
    openGraph: { type: "website", siteName: s.companyName, images: [{ url: "/photos/hero-terminal.jpg", width: 1920, height: 1280 }] },
    twitter: { card: "summary_large_image" },
    icons: { icon: "/icon.svg" },
    other: { "page-type": "service", "site-kind": "other" },
  };
}

export const viewport: Viewport = {
  themeColor: "#0e1726",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-type="service" className={`${geist.variable} ${geistMono.variable}`}>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
