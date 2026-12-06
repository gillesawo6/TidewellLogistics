import type { Metadata } from "next";
import { AuthSplit } from "../AuthShell";
import { RegisterForm } from "@/components/forms/AuthForms";

export const metadata: Metadata = { title: "Open an account", description: "Open a customer account to request quotations, book shipments and track them in one place." };

export default function RegisterPage() {
  return (
    <AuthSplit
      side="left"
      eyebrow="New customer"
      title="Open an account"
      lead="Request and accept quotations, book shipments and keep every document in one portal."
      panel={{
        photo: "/photos/air-cargo-loader.jpg",
        alt: "A cargo container on a loader beside an aircraft hold",
        position: "50% 55%",
        eyebrow: "How it works",
        statement: "One account for every shipment you send.",
        points: ["Request a quote with the route, weight and dates", "Accept the quotation online", "Track it to the signature at delivery"],
      }}
    >
      <RegisterForm />
    </AuthSplit>
  );
}
