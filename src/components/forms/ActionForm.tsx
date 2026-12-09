"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "@/components/ui/toast";
import { signOutEverywhere } from "@/components/auth/access";
import type { FormState } from "@/lib/form-state";

export function SubmitButton({ children, pendingText = "Saving…", className = "btn btn-primary" }: { children: React.ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

/**
 * Wraps a server action. The outcome is reported once, as a toast: success, an error, or a warning when fields
 * need fixing (the field messages stay beside their fields, passed to children). An expired session ends the
 * browser session and returns to sign-in with this page as the destination.
 */
export function ActionForm({
  action, children, className = "space-y-5", success = "Changes saved", resetOnSuccess,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  children: (state: FormState) => React.ReactNode;
  className?: string;
  success?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(success);
      if (resetOnSuccess) ref.current?.reset();
    } else if (state.code === "unauthenticated") {
      toast.warning("Session expired", { id: "session-expired" });
      signOutEverywhere().finally(() => router.replace(`/login?expired=1&next=${encodeURIComponent(pathname)}`));
    } else if (state.fields && Object.keys(state.fields).length) {
      toast.warning(state.error ?? "Check the highlighted fields");
    } else if (state.error) {
      toast.error(state.error, { description: state.description });
    }
    // Each result object is new, so this runs once per submission.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={ref} action={formAction} className={className} noValidate>
      {children(state)}
    </form>
  );
}
