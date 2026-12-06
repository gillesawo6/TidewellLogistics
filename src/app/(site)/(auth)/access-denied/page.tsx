import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/AccessDenied";

export const metadata: Metadata = { title: "Access restricted", robots: { index: false, follow: false } };

export default async function AccessDeniedPage({ searchParams }: { searchParams: Promise<{ r?: string; next?: string }> }) {
  const { r, next } = await searchParams;
  const reason = r === "disabled" || r === "error" ? r : "not_authorized";
  return <AccessDenied reason={reason} next={next} />;
}
