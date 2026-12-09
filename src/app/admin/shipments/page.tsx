import Link from "next/link";
import { ArrowDown, ArrowUp, Map as MapIcon } from "lucide-react";
import { PageTitle, Empty } from "@/components/app/AppShell";
import { OpsFilters } from "@/components/admin/OpsFilters";
import { ShipmentChip } from "@/components/ui/Status";
import { requireStaffPage, hasPerm } from "@/lib/server/auth";
import { applyFilters, countriesIn, filterRange, filtersToQuery, loadOpsRows, readFilters, type OpsRow } from "@/lib/server/ops";
import { MODE_LABEL } from "@/lib/domain";
import { fmtDate, fmtDateTime } from "@/lib/site";

export const metadata = { title: "Shipments" };

const PER_PAGE = 50;
const SORTS = {
  created: { label: "Booked", get: (r: OpsRow) => r.createdAt },
  updated: { label: "Last update", get: (r: OpsRow) => r.lastEventAt },
  eta: { label: "ETA", get: (r: OpsRow) => r.estimatedDelivery ?? "9999" },
  reference: { label: "Reference", get: (r: OpsRow) => r.reference },
  status: { label: "Status", get: (r: OpsRow) => r.status },
} as const;
type SortKey = keyof typeof SORTS;

export default async function AdminShipments({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await requireStaffPage("shipments.view");
  const sp = await searchParams;
  const f = readFilters(sp);
  const sort = (typeof sp.sort === "string" && sp.sort in SORTS ? sp.sort : "created") as SortKey;
  const dir = sp.dir === "asc" ? "asc" : "desc";

  let rows: OpsRow[] = [];
  let capped = false;
  let failed = false;
  try {
    ({ rows, capped } = await loadOpsRows(filterRange(f)));
  } catch (e) {
    console.error("[admin/shipments]", e);
    failed = true;
  }
  const { origins, destinations } = countriesIn(rows);
  const list = applyFilters(rows, f).sort((a, b) => {
    const x = SORTS[sort].get(a), y = SORTS[sort].get(b);
    return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1);
  });
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const shown = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const qs = (extra: Record<string, string | undefined>) => `/admin/shipments${filtersToQuery(f, { sort, dir, ...extra })}`;

  const SortTh = ({ k, children }: { k: SortKey; children: React.ReactNode }) => {
    const on = sort === k;
    const next = on && dir === "desc" ? "asc" : "desc";
    return (
      <th aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : undefined}>
        <Link href={qs({ sort: k, dir: next, page: undefined })} className="inline-flex items-center gap-1 hover:text-ink">
          {children}
          {on && (dir === "asc" ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />)}
        </Link>
      </th>
    );
  };

  return (
    <>
      <PageTitle
        title="Shipments"
        lead={failed ? "Couldn't load shipments." : `${list.length} match${list.length === 1 ? "" : "es"}${capped ? ` (searching the newest ${rows.length}; narrow the dates to reach older bookings)` : ""}`}
        actions={
          <>
            <Link href={`/admin/map${filtersToQuery(f)}`} className="btn btn-secondary"><MapIcon className="size-4" aria-hidden /> Open on the map</Link>
            {hasPerm(s, "shipments.create") && <Link href="/admin/shipments/new" className="btn btn-primary">New shipment</Link>}
          </>
        }
      />
      <OpsFilters f={f} origins={origins} destinations={destinations} action="/admin/shipments" clearHref="/admin/shipments" />

      {failed ? (
        <Empty title="The shipment list couldn't be loaded." body="The database didn't answer. Reload the page; if it keeps failing, check the server log." />
      ) : list.length === 0 ? (
        <Empty title={rows.length ? "No shipments match these filters." : "No shipments yet."} action={rows.length ? <Link href="/admin/shipments" className="btn btn-secondary btn-sm">Clear filters</Link> : hasPerm(s, "shipments.create") ? <Link href="/admin/shipments/new" className="btn btn-primary btn-sm">Create the first shipment</Link> : null} />
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="table min-w-[1080px]">
              <thead>
                <tr>
                  <SortTh k="reference">Tracking</SortTh>
                  <th>Sender → recipient</th>
                  <th>Origin</th>
                  <th>Destination</th>
                  <SortTh k="status">Status</SortTh>
                  <SortTh k="created">Booked</SortTh>
                  <SortTh k="updated">Last update</SortTh>
                  <SortTh k="eta">ETA</SortTh>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <Link href={`/admin/shipments/${x.id}`} className="t-mono link-u font-medium">{x.trackingNumber}</Link>
                      <span className="t-small t-mono block">{x.reference} · {MODE_LABEL[x.mode].split(" ")[0]}</span>
                    </td>
                    <td className="max-w-[220px]">
                      <span className="block truncate font-medium">{x.customerName}</span>
                      <span className="t-small block truncate">→ {x.recipientName ?? "recipient not recorded"}</span>
                    </td>
                    <td>{x.origin.city}<span className="t-small block">{x.origin.countryName}</span></td>
                    <td>{x.destination.city}<span className="t-small block">{x.destination.countryName}</span></td>
                    <td>
                      <ShipmentChip status={x.status} />
                      <span className="mt-1 flex flex-wrap gap-1">
                        {x.stale && <span className="chip chip-warn !h-5 !text-[0.7rem]">No update 3d+</span>}
                        {x.overdue && <span className="chip chip-warn !h-5 !text-[0.7rem]">Past ETA</span>}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">{fmtDate(x.createdAt)}</td>
                    <td className="whitespace-nowrap text-sm">{fmtDateTime(x.lastEventAt).replace(" UTC", "")}</td>
                    <td className="whitespace-nowrap">{x.deliveredAt ? `Delivered ${fmtDate(x.deliveredAt)}` : fmtDate(x.estimatedDelivery)}</td>
                    <td className="whitespace-nowrap text-right">
                      <Link href={`/admin/map${filtersToQuery(f, { focus: x.id })}`} className="btn btn-ghost btn-sm" aria-label={`Show ${x.trackingNumber} on the map`}><MapIcon className="size-4" aria-hidden /></Link>
                      <Link href={`/admin/shipments/${x.id}`} className="btn btn-secondary btn-sm">Open</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-5 flex items-center justify-between gap-3 text-sm">
              <span className="text-muted">Page {page} of {pages} · {PER_PAGE} per page</span>
              <span className="flex gap-2">
                {page > 1 ? <Link className="btn btn-secondary btn-sm" href={qs({ page: String(page - 1) })}>Previous</Link> : null}
                {page < pages ? <Link className="btn btn-secondary btn-sm" href={qs({ page: String(page + 1) })}>Next</Link> : null}
              </span>
            </nav>
          )}
        </>
      )}
    </>
  );
}
