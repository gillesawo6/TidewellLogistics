"use client";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { setRoleAction } from "@/app/admin/actions";

export function RoleForm({ roles }: { roles: [string, string][] }) {
  return (
    <ActionForm action={setRoleAction} success="Role updated. It applies at their next sign-in." className="space-y-4">
      {(st) => (
        <>
          <div>
            <label className="label" htmlFor="r-email">Account email</label>
            <input id="r-email" name="email" type="email" className="input" aria-invalid={!!st?.fields?.email} />
            <p className="hint">The person must have registered first.</p>
          </div>
          <div>
            <label className="label" htmlFor="r-role">Role</label>
            <select id="r-role" name="role" className="input">{roles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </div>
          <SubmitButton>Assign role</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
