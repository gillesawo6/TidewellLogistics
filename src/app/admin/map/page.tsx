import { PageTitle } from "@/components/app/AppShell";
import { OpsMap, type Hub } from "@/components/map/OpsMap";
import { requireStaffPage } from "@/lib/server/auth";
import { countriesIn, filterRange, loadOpsRows, readFilters, type OpsRow } from "@/lib/server/ops";
import { getSettings } from "@/lib/server/content";
import { resolvePlaceText } from "@/lib/server/locations";

export const metadata = { title: "Operations map" };

/**
 * The geographic view of the shipment records. The server loads the shipments booked in the chosen date range
 * (masked fields only); the browser applies the other filters to the list and the map together, so they always
 * show the same set.
 */
export default async function MapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaffPage("shipments.view", "/admin/map");
  const sp = await searchParams;
  const f = readFilters(sp);
  const focus = typeof sp.focus === "string" ? sp.focus.slice(0, 64) : null;

  let rows: OpsRow[] = [];
  let capped = false;
  let error: string | null = null;
  try {
    ({ rows, capped } = await loadOpsRows(filterRange(f)));
  } catch (e) {
    console.error("[admin/map]", e);
    error = "The shipment records couldn't be loaded. Reload to try again.";
  }

  const settings = await getSettings();
  const hubs: Hub[] = settings.offices.flatMap((o) => {
    const at = o.lat != null && o.lng != null ? { lat: o.lat, lng: o.lng } : resolvePlaceText(`${o.city}, ${o.country}`);
    return at ? [{ name: o.name, address: [o.street, o.city, o.country].filter(Boolean).join(", "), lat: at.lat, lng: at.lng }] : [];
  });
  const { origins, destinations } = countriesIn(rows);

  return (
    <>
      <PageTitle
        title="Operations map"
        lead="Origins, destinations and last recorded locations from the shipment records. Positions come from tracking updates, not live GPS."
      />
      <OpsMap
        key={`${f.from ?? ""}|${f.to ?? ""}`}
        rows={rows}
        hubs={hubs}
        hubsMissing={settings.offices.length - hubs.length}
        initial={{ q: f.q ?? "", status: f.status ?? "", mode: f.mode ?? "", oc: f.oc ?? "", dc: f.dc ?? "", from: f.from ?? "", to: f.to ?? "" }}
        origins={origins}
        destinations={destinations}
        focus={focus}
        capped={capped}
        error={error}
        loadedAt={new Date().toISOString()}
      />
    </>
  );
}
