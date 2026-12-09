"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, type Timestamp } from "firebase/firestore";
import { AlertTriangle, Loader2 } from "lucide-react";
import { clientDb } from "@/lib/firebase/client";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/rbac";
import { AUTHZ_COLLECTION, PROVIDERS, PROVIDER_LABEL, STATUSES, normalizeEmail, type AccessStatus, type Provider } from "@/lib/staff-access";
import { Banner } from "@/components/forms/AuthForms";
import { toast } from "@/components/ui/toast";
import { logError } from "@/lib/errors";

type Row = {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  status: AccessStatus;
  allowedProviders: Provider[];
  lastSignInAt?: Timestamp | null;
};

const STATUS_LABEL: Record<AccessStatus, string> = { active: "Active", disabled: "Disabled", revoked: "Revoked" };
/** Firestore write failures through the shared dictionary, with the rule spelled out for a refusal. */
const errText = (e: unknown) => {
  const m = logError("staff-access.save", e);
  return (e as { code?: string }).code === "permission-denied"
    ? { title: "Insufficient permissions", description: "Only an active owner can manage access, and never their own record." }
    : { title: m.title === "Something went wrong" ? "Unable to save changes" : m.title, description: m.description };
};
/** Outcomes as toasts. */
const report = (m: { tone: "ok" | "err"; text: string; description?: string } | null) => {
  if (!m) return;
  if (m.tone === "ok") toast.success(m.text, { description: m.description });
  else toast.error(m.text, { description: m.description });
};

/**
 * The authorization list, managed in the browser and enforced by firestore.rules: only an active super_admin
 * can read the list or write a record, never their own, and only with valid fields. Changes apply at once:
 * the affected person's open admin notices through its live check and their next request is re-checked.
 */
export function StaffAccessManager({ me }: { me: { uid: string; email: string } }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(
    () =>
      onSnapshot(
        query(collection(clientDb, AUTHZ_COLLECTION), orderBy("email")),
        (snap) => {
          setLoadError(false);
          setRows(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Row, "uid">) })));
        },
        () => setLoadError(true),
      ),
    [],
  );

  // The same email on two UIDs means two Firebase accounts for one address: flag it for a manual merge.
  const dupes = useMemo(() => {
    const n = new Map<string, number>();
    rows?.forEach((r) => n.set(r.email, (n.get(r.email) ?? 0) + 1));
    return new Set([...n].filter(([, c]) => c > 1).map(([e]) => e));
  }, [rows]);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,22rem)_1fr]">
      <section className="card h-fit p-6">
        <h2 className="font-semibold">Grant access</h2>
        <p className="t-small mt-1">The person needs a Firebase account first: add them in Firebase Console → Authentication, or ask them to sign in once and send you the reference shown on their refusal screen.</p>
        <AddForm me={me} />
      </section>

      <section className="card overflow-x-auto">
        {loadError && <div className="p-5"><Banner tone="err">The list couldn&rsquo;t be loaded. Check your connection; it reconnects by itself.</Banner></div>}
        {!rows && !loadError && (
          <p className="flex items-center gap-2 p-6 text-sm text-muted"><Loader2 aria-hidden className="size-4 animate-spin" /> Loading the authorization list…</p>
        )}
        {rows && (
          <table className="table min-w-[860px]">
            <thead>
              <tr><th>Person</th><th>Role</th><th>Status</th><th>Sign-in methods</th><th>Last sign-in</th><th className="sr-only">Save</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => <RowEditor key={r.uid} r={r} self={r.uid === me.uid} me={me} dupe={dupes.has(r.email)} />)}
              {rows.length === 0 && <tr><td colSpan={6} className="text-muted">No one is on the list yet.</td></tr>}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function ProviderChecks({ value, onChange, idPrefix, disabled }: { value: Provider[]; onChange: (v: Provider[]) => void; idPrefix: string; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      {PROVIDERS.map((p) => (
        <label key={p} htmlFor={`${idPrefix}-${p}`} className="flex min-h-9 items-center gap-2 text-sm">
          <input
            id={`${idPrefix}-${p}`}
            type="checkbox"
            className="size-4 accent-[var(--color-ink)]"
            checked={value.includes(p)}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked ? [...value, p] : value.filter((x) => x !== p))}
          />
          {PROVIDER_LABEL[p]}
        </label>
      ))}
    </div>
  );
}

function AddForm({ me }: { me: { uid: string; email: string } }) {
  const [f, setF] = useState({ uid: "", email: "", displayName: "", role: "support" as Role, providers: ["google.com", "password"] as Provider[] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const setMsg = report;
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const uid = f.uid.trim();
    const email = normalizeEmail(f.email);
    const er: Record<string, string> = {};
    if (!/^[A-Za-z0-9]{20,128}$/.test(uid)) er.uid = "Paste the UID exactly as Firebase shows it";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) er.email = "Enter the email the account signs in with";
    if (f.displayName.trim().length < 1) er.displayName = "Enter their name";
    if (!f.providers.length) er.providers = "Allow at least one sign-in method";
    if (uid === me.uid) er.uid = "You can't add yourself";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const ref = doc(clientDb, AUTHZ_COLLECTION, uid);
      if ((await getDoc(ref)).exists()) {
        setMsg({ tone: "err", text: "Already on the list", description: "Change their access in the table instead." });
        return;
      }
      await setDoc(ref, {
        email,
        displayName: f.displayName.trim(),
        role: f.role,
        status: "active",
        allowedProviders: f.providers,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: normalizeEmail(me.email),
        updatedBy: normalizeEmail(me.email),
      });
      setF({ uid: "", email: "", displayName: "", role: "support", providers: ["google.com", "password"] });
      setMsg({ tone: "ok", text: "Access granted", description: `${email} can now sign in.` });
    } catch (err) {
      { const m = errText(err); setMsg({ tone: "err", text: m.title, description: m.description }); }
    } finally {
      setBusy(false);
    }
  }

  const input = (k: "uid" | "email" | "displayName", label: string, hint?: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label className="label" htmlFor={`add-${k}`}>{label}</label>
      <input id={`add-${k}`} className={`input ${k === "uid" ? "t-mono text-sm" : ""}`} value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `add-${k}-err` : hint ? `add-${k}-hint` : undefined} {...extra} />
      {errors[k] ? <p id={`add-${k}-err`} className="err" role="alert">{errors[k]}</p> : hint ? <p id={`add-${k}-hint`} className="hint">{hint}</p> : null}
    </div>
  );

  return (
    <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
      {input("uid", "Firebase UID", "Authentication → Users → User UID", { autoComplete: "off", spellCheck: false })}
      {input("email", "Email", "Must match the account's sign-in email", { type: "email", autoComplete: "off" })}
      {input("displayName", "Name", undefined, { autoComplete: "off" })}
      <div>
        <label className="label" htmlFor="add-role">Role</label>
        <select id="add-role" className="input" value={f.role} onChange={(e) => setF((x) => ({ ...x, role: e.target.value as Role }))}>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
      </div>
      <fieldset>
        <legend className="label">Sign-in methods</legend>
        <ProviderChecks idPrefix="add" value={f.providers} onChange={(v) => setF((x) => ({ ...x, providers: v }))} />
        {errors.providers && <p className="err" role="alert">{errors.providers}</p>}
      </fieldset>
      <button className="btn btn-primary w-full" disabled={busy}>
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
        {busy ? "Granting…" : "Grant access"}
      </button>
    </form>
  );
}

function RowEditor({ r, self, me, dupe }: { r: Row; self: boolean; me: { email: string }; dupe: boolean }) {
  const [role, setRole] = useState<Role>(r.role);
  const [status, setStatus] = useState<AccessStatus>(r.status);
  const [providers, setProviders] = useState<Provider[]>(r.allowedProviders ?? []);
  const [busy, setBusy] = useState(false);
  const setMsg = report;
  // A live update from elsewhere resets the row.
  useEffect(() => {
    setRole(r.role);
    setStatus(r.status);
    setProviders(r.allowedProviders ?? []);
  }, [r.role, r.status, r.allowedProviders]);

  const dirty = role !== r.role || status !== r.status || providers.slice().sort().join() !== (r.allowedProviders ?? []).slice().sort().join();
  const id = `row-${r.uid}`;

  async function save() {
    if (!providers.length) return void toast.warning("Allow at least one sign-in method");
    setBusy(true);
    setMsg(null);
    try {
      await updateDoc(doc(clientDb, AUTHZ_COLLECTION, r.uid), { role, status, allowedProviders: providers, updatedAt: serverTimestamp(), updatedBy: normalizeEmail(me.email) });
      setMsg({ tone: "ok", text: "Changes saved", description: status === "active" ? "Applies now." : "Their access has ended." });
    } catch (err) {
      { const m = errText(err); setMsg({ tone: "err", text: m.title, description: m.description }); }
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr className="align-top">
      <td>
        <p className="font-medium">{r.displayName} {self && <span className="chip ml-1">You</span>}</p>
        <p className="t-small break-all">{r.email}</p>
        <p className="t-mono mt-1 break-all text-[0.7rem] text-muted">{r.uid}</p>
        {dupe && <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-danger"><AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />This email is on two accounts. Keep one (README, Keep one (see the setup guide, &ldquo;Duplicate accounts&rdquo;)ldquo;Two accounts for one personKeep one (see the setup guide, &ldquo;Duplicate accounts&rdquo;)rdquo;).</p>}
      </td>
      <td>
        <label className="sr-only" htmlFor={`${id}-role`}>Role for {r.email}</label>
        <select id={`${id}-role`} className="input min-h-10 py-2 text-sm" value={role} disabled={self || busy} onChange={(e) => setRole(e.target.value as Role)}>
          {ROLES.map((x) => <option key={x} value={x}>{ROLE_LABEL[x]}</option>)}
          {!ROLES.includes(r.role) && <option value={r.role}>Unknown role: {String(r.role)}</option>}
        </select>
      </td>
      <td>
        <label className="sr-only" htmlFor={`${id}-status`}>Status for {r.email}</label>
        <select id={`${id}-status`} className="input min-h-10 py-2 text-sm" value={status} disabled={self || busy} onChange={(e) => setStatus(e.target.value as AccessStatus)}>
          {STATUSES.map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}
        </select>
      </td>
      <td><ProviderChecks idPrefix={id} value={providers} onChange={setProviders} disabled={self || busy} /></td>
      <td className="t-small whitespace-nowrap">{r.lastSignInAt ? r.lastSignInAt.toDate().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Never"}</td>
      <td className="w-36">
        {self ? (
          <p className="t-small">Another owner manages your record.</p>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        )}
      </td>
    </tr>
  );
}
