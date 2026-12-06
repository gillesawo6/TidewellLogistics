import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { AuthUtility } from "../AuthShell";
import { ForgotForm } from "@/components/forms/AuthForms";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

export default function ForgotPage() {
  return (
    <AuthUtility icon={<KeyRound className="size-6" aria-hidden strokeWidth={1.75} />} title="Reset your password" lead="Enter the email you signed up with and we'll send a link to choose a new password.">
      <ForgotForm />
    </AuthUtility>
  );
}
