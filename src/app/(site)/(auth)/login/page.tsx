import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthSplit } from "../AuthShell";
import { LoginForm } from "@/components/forms/AuthForms";
import { getSession } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Staff sign-in", description: "Sign in to the Tidewell operations portal.", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; expired?: string }> }) {
  const { next, reset, expired } = await searchParams;
  // Already signed in with a valid staff session: straight to where they were going.
  if (await getSession()) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin");
  return (
    <AuthSplit
      eyebrow="Operations portal"
      title="Staff sign-in"
      lead="For Tidewell staff. Sign in with Google or with your work email."
      panel={{
        photo: "/photos/douala-port.jpg",
        alt: "Stacked containers and trucks on the quay at the Port of Douala",
        position: "50% 60%",
        eyebrow: "Behind every booking",
        statement: "Quotes, shipments and the paperwork between them.",
        points: ["Price and send quotations from the rate cards", "Post milestones and documents to each shipment", "Answer messages and follow every email sent", "Keep services and site content up to date"],
      }}
    >
      <LoginForm
        next={next}
        notice={reset ? "Password changed. Sign in with your new password." : expired ? "Your session ended. Please sign in again." : undefined}
      />
    </AuthSplit>
  );
}
