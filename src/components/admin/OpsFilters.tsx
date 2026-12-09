import Link from "next/link";
import { MODES, MODE_LABEL, SHIPMENT_STATUSES, SHIPMENT_STATUS_LABEL, STATUS_GROUPS, STATUS_GROUP_LABEL, type StatusGroup } from "@/lib/domain";

type F = { q?: string; status?: string; mode?: string; from?: string; to?: string; oc?: string; dc?: string };

/**
 * Shipment filters as a plain GET form: works without JavaScript, and the URL is shareable. The directory and the
 * operations map read the same parameters, so "Open on the map" carries the filter across.
 */
export function OpsFilters({
  f, origins, destinations, action, clearHref, extra,
}: {
  f: F;
  origins: [string, string][];
  destinations: [string, string][];
  action: string;
  clearHref: string;
  extra?: React.ReactNode;
}) {
  const active = Object.values(f).some(Boolean);
  return (
    <form action={action} role="search" aria-label="Filter shipments" className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1.6fr)_repeat(4,minmax(0,1fr))]">
      <div className="sm:col-span-2 lg:col-span-1">
        <label className="sr-only" htmlFor="of-q">Search</label>
        <input id="of-q" name="q" defaultValue={f.q} placeholder="Tracking no., reference, customer, recipient, city…" className="input" />
      </div>
      <Select id="of-status" name="status" label="Status" value={f.status}>
        <option value="">All statuses</option>
        <option value="open">All open</option>
        <option value="attention">Needs attention</option>
        <optgroup label="Stage">
          {(Object.keys(STATUS_GROUPS) as StatusGroup[]).map((g) => <option key={g} value={g}>{STATUS_GROUP_LABEL[g]}</option>)}
        </optgroup>
        <optgroup label="Exact status">
          {SHIPMENT_STATUSES.map((s) => <option key={s} value={s}>{SHIPMENT_STATUS_LABEL[s]}</option>)}
        </optgroup>
      </Select>
      <Select id="of-mode" name="mode" label="Method" value={f.mode}>
        <option value="">All methods</option>
        {MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
      </Select>
      <Select id="of-oc" name="oc" label="Origin country" value={f.oc}>
        <option value="">Any origin</option>
        {origins.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
      </Select>
      <Select id="of-dc" name="dc" label="Destination country" value={f.dc}>
        <option value="">Any destination</option>
        {destinations.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
      </Select>
      <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-5">
        <div>
          <label className="text-xs font-semibold text-muted" htmlFor="of-from">Booked from</label>
          <input id="of-from" name="from" type="date" defaultValue={f.from} className="input mt-1 !min-h-10 !py-1.5" />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted" htmlFor="of-to">to</label>
          <input id="of-to" name="to" type="date" defaultValue={f.to} className="input mt-1 !min-h-10 !py-1.5" />
        </div>
        {extra}
        <button className="btn btn-primary btn-sm">Apply</button>
        {active && <Link href={clearHref} className="btn btn-ghost btn-sm">Clear filters</Link>}
      </div>
    </form>
  );
}

function Select({ id, name, label, value, children }: { id: string; name: string; label: string; value?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="sr-only" htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={value ?? ""} className="input">{children}</select>
    </div>
  );
}
