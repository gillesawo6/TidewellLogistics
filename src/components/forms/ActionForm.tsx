"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/form-state";

export function SubmitButton({ children, pendingText = "Saving…", className = "btn btn-primary" }: { children: React.ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

/** Wraps a server action with inline success/error feedback. Children receive field errors. */
export function ActionForm({
  action, children, className = "space-y-5", success = "Saved.", resetOnSuccess,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  children: (state: FormState) => React.ReactNode;
  className?: string;
  success?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className} noValidate>
      {children(state)}
      <div aria-live="polite">
        {state?.ok && <p className="rounded-2xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok">{success}</p>}
        {state?.error && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{state.error}</p>}
      </div>
    </form>
  );
}
