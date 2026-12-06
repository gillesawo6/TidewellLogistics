import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MailCheck } from "lucide-react";
import { AuthUtility } from "../AuthShell";
import { VerifyPanel } from "@/components/forms/AuthForms";
import { getSession } from "@/lib/server/auth";
import { isStaff } from "@/lib/rbac";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ verified?: string }> }) {
  const { verified } = await searchParams;
  const s = await getSession();
  if (s?.emailVerified) redirect(isStaff(s.profile.role) ? "/admin" : "/portal");
  return (
    <AuthUtility icon={<MailCheck className="size-6" aria-hidden strokeWidth={1.75} />} title="Confirm your email" back={null}>
      <VerifyPanel email={s?.email ?? null} verifiedParam={!!verified} />
    </AuthUtility>
  );
}
