"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, Map as MLMap, MapMouseEvent, Popup } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { RefreshCw, X, ExternalLink, Search } from "lucide-react";
import { ShipmentChip } from "@/components/ui/Status";
import { applyFilters, filtersToQuery, type OpsFilters, type OpsRow } from "@/lib/ops-shared";
import { MODES, MODE_LABEL, SHIPMENT_STATUSES, SHIPMENT_STATUS_LABEL, STATUS_GROUPS, STATUS_GROUP_LABEL, type StatusGroup } from "@/lib/domain";
import { fmtDate, fmtDateTime } from "@/lib/site";
import { STYLE, WORKER_URL, arc, greatCircleKm } from "./RouteMap";

export type Hub = { name: string; address: string; lat: number; lng: number };
type Layers = { origin: boolean; destination: boolean; current: boolean; routes: boolean; hubs: boolean };

const COLOR = { origin: "#0e1726", destination: "#b8532a", current: "#1f4e5f", hub: "#2f7d4f", route: "#0e1726", selected: "#b8532a" };
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
const located = (p: { lat: number | null; lng: number | null }): p is { lat: number; lng: number } => p.lat != null && p.lng != null;
const onMap = (r: OpsRow) => located(r.origin) || located(r.destination) || !!r.lastLocation;

/**
 * Operations map: the filtered shipment list and the map are one view. Selecting a row selects its markers and
 * frames them; clicking a marker selects its row. Filters update both, and are mirrored into the URL so the view
 * can be shared or reopened in the directory.
 */
export function OpsMap({
  rows, hubs, hubsMissing, initial, origins, destinations, focus, capped, error, loadedAt,
}: {
  rows: OpsRow[];
  hubs: Hub[];
  hubsMissing: number;
  initial: Required<Pick<OpsFilters, "q" | "status" | "mode" | "oc" | "dc" | "from" | "to">>;
  origins: [string, string][];
  destinations: [string, string][];
  focus: string | null;
  capped: boolean;
  error: string | null;
  loadedAt: string;
}) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [selected, setSelected] = useState<string | null>(focus);
  const [layers, setLayers] = useState<Layers>({ origin: true, destination: true, current: true, routes: true, hubs: true });
  const [auto, setAuto] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mapState, setMapState] = useState<"loading" | "ready" | "failed">("loading");
  const [route, setRoute] = useState<{ id: string; text: string } | null>(null);

  const list = useMemo(() => applyFilters(rows, { q: f.q, status: f.status, mode: f.mode, oc: f.oc, dc: f.dc }), [rows, f.q, f.status, f.mode, f.oc, f.dc]);
  const sel = useMemo(() => rows.find((r) => r.id === selected) ?? null, [rows, selected]);
  const unplaced = list.filter((r) => !onMap(r)).length;

  // Keep the URL in step with the filters (no server round trip for the in-memory ones).
  useEffect(() => {
    const qs = filtersToQuery(f, { focus: selected ?? undefined });
    window.history.replaceState(null, "", `/admin/map${qs}`);
  }, [f, selected]);

  // A refresh re-renders the server component with fresh records.
  const refresh = useCallback(() => {
    setRefreshing(true);
    router.refresh();
  }, [router]);
  useEffect(() => setRefreshing(false), [loadedAt]);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 60_000);
    return () => clearInterval(t);
  }, [auto, refresh]);

  /* ── Map setup ── */
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const popup = useRef<Popup | null>(null);
  const selectFromMap = useRef<(id: string) => void>(() => {});
  selectFromMap.current = (id) => setSelected(id);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ml = await import("maplibre-gl");
        if (ml.getWorkerUrl() !== WORKER_URL) ml.setWorkerUrl(WORKER_URL);
        if (cancelled || !box.current) return;
        const m = new ml.Map({ container: box.current, style: STYLE, center: [-1.9, 52.5], zoom: 3, attributionControl: { compact: true } });
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        m.addControl(new ml.FullscreenControl(), "top-right");
        m.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-left");
        m.on("error", (e) => console.warn("[ops-map]", e.error?.message));
        m.on("load", () => {
          if (cancelled) return;
          m.addSource("routes", { type: "geojson", data: EMPTY });
          m.addSource("sel-route", { type: "geojson", data: EMPTY });
          m.addSource("points", { type: "geojson", data: EMPTY, cluster: true, clusterRadius: 42, clusterMaxZoom: 7 });
          m.addSource("hubs", { type: "geojson", data: EMPTY });
          m.addLayer({ id: "routes", type: "line", source: "routes", paint: { "line-color": COLOR.route, "line-width": 1.2, "line-opacity": 0.28, "line-dasharray": [2, 2] } });
          m.addLayer({ id: "sel-route-casing", type: "line", source: "sel-route", paint: { "line-color": "#fff", "line-width": 6, "line-opacity": 0.9 }, layout: { "line-cap": "round", "line-join": "round" } });
          m.addLayer({
            id: "sel-route", type: "line", source: "sel-route",
            paint: { "line-color": COLOR.selected, "line-width": 3 },
            layout: { "line-cap": "round", "line-join": "round" },
          });
          m.addLayer({ id: "sel-route-dashed", type: "line", source: "sel-route", filter: ["==", ["get", "kind"], "straight"], paint: { "line-color": "#fff", "line-width": 1.2, "line-dasharray": [1, 3] } });
          m.addLayer({
            id: "clusters", type: "circle", source: "points", filter: ["has", "point_count"],
            paint: { "circle-color": "#0e1726", "circle-opacity": 0.85, "circle-radius": ["step", ["get", "point_count"], 14, 10, 18, 50, 24], "circle-stroke-width": 3, "circle-stroke-color": "#fff" },
          });
          m.addLayer({
            id: "cluster-count", type: "symbol", source: "points", filter: ["has", "point_count"],
            layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Open Sans Bold"], "text-size": 12 },
            paint: { "text-color": "#fff" },
          });
          m.addLayer({
            id: "points", type: "circle", source: "points", filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-color": ["match", ["get", "kind"], "origin", COLOR.origin, "destination", COLOR.destination, COLOR.current],
              "circle-radius": ["case", ["get", "sel"], 9, 6],
              "circle-stroke-width": ["case", ["get", "sel"], 3, 2],
              "circle-stroke-color": ["case", ["get", "sel"], COLOR.selected, "#fff"],
            },
          });
          m.addLayer({
            id: "hubs", type: "circle", source: "hubs",
            paint: { "circle-color": COLOR.hub, "circle-radius": 8, "circle-stroke-width": 3, "circle-stroke-color": "#fff" },
          });
          m.on("click", "points", (e: MapMouseEvent & { features?: GeoJSON.Feature[] }) => {
            const id = e.features?.[0]?.properties?.id;
            if (typeof id === "string") selectFromMap.current(id);
          });
          m.on("click", "clusters", async (e: MapMouseEvent & { features?: GeoJSON.Feature[] }) => {
            const feat = e.features?.[0];
            const cid = feat?.properties?.cluster_id;
            if (cid == null || feat?.geometry.type !== "Point") return;
            const zoom = await (m.getSource("points") as GeoJSONSource).getClusterExpansionZoom(cid);
            m.easeTo({ center: feat.geometry.coordinates as [number, number], zoom });
          });
          m.on("click", "hubs", (e: MapMouseEvent & { features?: GeoJSON.Feature[] }) => {
            const p = e.features?.[0]?.properties;
            if (!p) return;
            popup.current?.remove();
            const el = document.createElement("div");
            el.style.font = "500 13px/1.4 var(--font-geist), system-ui";
            const b = document.createElement("strong");
            b.textContent = String(p.name);
            const a = document.createElement("div");
            a.style.color = "#5b6472";
            a.textContent = String(p.address);
            el.append(b, a);
            popup.current = new ml.Popup({ closeButton: true, offset: 12 }).setLngLat(e.lngLat).setDOMContent(el).addTo(m);
          });
          for (const id of ["points", "clusters", "hubs"]) {
            m.on("mouseenter", id, () => (m.getCanvas().style.cursor = "pointer"));
            m.on("mouseleave", id, () => (m.getCanvas().style.cursor = ""));
          }
          setMapState("ready");
        });
        map.current = m;
      } catch (e) {
        console.error("[ops-map]", e);
        if (!cancelled) setMapState("failed");
      }
    })();
    return () => {
      cancelled = true;
      popup.current?.remove();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  /* ── Data → map ── */
  useEffect(() => {
    const m = map.current;
    if (!m || mapState !== "ready") return;
    const pts: GeoJSON.Feature[] = [];
    const lines: GeoJSON.Feature[] = [];
    for (const r of list) {
      const s = r.id === selected;
      if (layers.origin && located(r.origin)) pts.push(pt(r.origin, { id: r.id, kind: "origin", sel: s }));
      if (layers.destination && located(r.destination)) pts.push(pt(r.destination, { id: r.id, kind: "destination", sel: s }));
      const here = r.lastLocation;
      const atEnd = here && [r.origin, r.destination].some((p) => p.lat === here.lat && p.lng === here.lng);
      if (layers.current && here && !atEnd && r.status !== "delivered") pts.push(pt(here, { id: r.id, kind: "current", sel: s }));
      if (layers.routes && !s && located(r.origin) && located(r.destination)) lines.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: arc(r.origin, r.destination, 32) } });
    }
    (m.getSource("points") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: pts });
    (m.getSource("routes") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: lines });
    (m.getSource("hubs") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: layers.hubs ? hubs.map((h) => pt(h, { name: h.name, address: h.address })) : [],
    });
  }, [list, selected, layers, hubs, mapState]);

  /* ── Selection → route line and viewport ── */
  useEffect(() => {
    const m = map.current;
    if (!m || mapState !== "ready") return;
    const src = m.getSource("sel-route") as GeoJSONSource | undefined;
    if (!sel) {
      src?.setData(EMPTY);
      setRoute(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const ml = await import("maplibre-gl");
      const o = sel.origin, d = sel.destination;
      const bounds = new ml.LngLatBounds();
      [o, d].forEach((p) => located(p) && bounds.extend([p.lng, p.lat]));
      if (sel.lastLocation) bounds.extend([sel.lastLocation.lng, sel.lastLocation.lat]);
      if (located(o) && located(d)) {
        let coords: [number, number][] | null = null;
        let text = `Straight line, ${greatCircleKm(o, d).toLocaleString("en-GB")} km. Not a calculated route.`;
        if (sel.mode === "road") {
          try {
            const r = await fetch(`/api/geo/route?from=${o.lat},${o.lng}&to=${d.lat},${d.lng}`).then((x) => x.json());
            if (r.ok) {
              coords = r.coordinates;
              text = `Road route, ${Number(r.distanceKm).toLocaleString("en-GB")} km (${r.source}).`;
            } else text = `${r.reason ?? "No road route."} Showing a straight line, ${greatCircleKm(o, d).toLocaleString("en-GB")} km.`;
          } catch {
            text = `Routing unavailable. Showing a straight line, ${greatCircleKm(o, d).toLocaleString("en-GB")} km.`;
          }
        }
        if (cancelled) return;
        const line = coords ?? arc(o, d);
        line.forEach((c) => bounds.extend(c));
        src?.setData({ type: "Feature", properties: { kind: coords ? "road" : "straight" }, geometry: { type: "LineString", coordinates: line } });
        setRoute({ id: sel.id, text });
      } else {
        src?.setData(EMPTY);
        setRoute({ id: sel.id, text: "Only one end of this shipment has coordinates, so no connection is drawn." });
      }
      if (!bounds.isEmpty()) m.fitBounds(bounds, { padding: 80, maxZoom: 8, duration: 800 });
    })();
    return () => {
      cancelled = true;
    };
  }, [sel, mapState]);

  // Fit the whole filtered set when the filters change and nothing is selected.
  const filterKey = `${f.q}|${f.status}|${f.mode}|${f.oc}|${f.dc}|${mapState}`;
  useEffect(() => {
    const m = map.current;
    if (!m || mapState !== "ready" || selected) return;
    (async () => {
      const ml = await import("maplibre-gl");
      const b = new ml.LngLatBounds();
      list.forEach((r) => [r.origin, r.destination].forEach((p) => located(p) && b.extend([p.lng, p.lat])));
      if (!b.isEmpty()) m.fitBounds(b, { padding: 60, maxZoom: 6, duration: 600 });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  // Bring the selected row into view when it was picked on the map.
  useEffect(() => {
    if (!selected) return;
    document.getElementById(`row-${selected}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  const setFilter = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const dateChanged = f.from !== initial.from || f.to !== initial.to;
  const anyFilter = Object.values(f).some(Boolean);

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{error}</p>}

      <form
        className="card grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-[minmax(200px,1.5fr)_repeat(4,minmax(0,1fr))_auto_auto]"
        role="search"
        aria-label="Filter shipments on the map"
        onSubmit={(e) => {
          e.preventDefault();
          if (dateChanged) router.push(`/admin/map${filtersToQuery(f)}`);
        }}
      >
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="m-q" className="sr-only">Search</label>
          <input id="m-q" className="input !pl-9" placeholder="Tracking no., customer, city…" value={f.q} onChange={setFilter("q")} />
        </div>
        <label className="sr-only" htmlFor="m-status">Status</label>
        <select id="m-status" className="input" value={f.status} onChange={setFilter("status")}>
          <option value="">All statuses</option>
          <option value="open">All open</option>
          <option value="attention">Needs attention</option>
          <optgroup label="Stage">{(Object.keys(STATUS_GROUPS) as StatusGroup[]).map((g) => <option key={g} value={g}>{STATUS_GROUP_LABEL[g]}</option>)}</optgroup>
          <optgroup label="Exact status">{SHIPMENT_STATUSES.map((s) => <option key={s} value={s}>{SHIPMENT_STATUS_LABEL[s]}</option>)}</optgroup>
        </select>
        <label className="sr-only" htmlFor="m-mode">Method</label>
        <select id="m-mode" className="input" value={f.mode} onChange={setFilter("mode")}>
          <option value="">All methods</option>
          {MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
        </select>
        <label className="sr-only" htmlFor="m-oc">Origin country</label>
        <select id="m-oc" className="input" value={f.oc} onChange={setFilter("oc")}>
          <option value="">Any origin</option>
          {origins.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
        <label className="sr-only" htmlFor="m-dc">Destination country</label>
        <select id="m-dc" className="input" value={f.dc} onChange={setFilter("dc")}>
          <option value="">Any destination</option>
          {destinations.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
        <div className="flex items-center gap-1.5">
          <label className="sr-only" htmlFor="m-from">Booked from</label>
          <input id="m-from" type="date" className="input !min-h-11 !px-2 text-sm" value={f.from} onChange={setFilter("from")} title="Booked from" />
          <label className="sr-only" htmlFor="m-to">Booked to</label>
          <input id="m-to" type="date" className="input !min-h-11 !px-2 text-sm" value={f.to} onChange={setFilter("to")} title="Booked to" />
        </div>
        <div className="flex items-center gap-1.5">
          {dateChanged && <button className="btn btn-primary btn-sm">Load dates</button>}
          {anyFilter && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSelected(null); if (initial.from || initial.to) router.push("/admin/map"); else setF({ q: "", status: "", mode: "", oc: "", dc: "", from: "", to: "" }); }}>
              Clear
            </button>
          )}
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <legend className="sr-only">Map layers</legend>
          <LayerToggle on={layers.origin} set={(v) => setLayers((l) => ({ ...l, origin: v }))} color={COLOR.origin} label="Origins" />
          <LayerToggle on={layers.destination} set={(v) => setLayers((l) => ({ ...l, destination: v }))} color={COLOR.destination} label="Destinations" />
          <LayerToggle on={layers.current} set={(v) => setLayers((l) => ({ ...l, current: v }))} color={COLOR.current} label="Last recorded location" />
          <LayerToggle on={layers.hubs} set={(v) => setLayers((l) => ({ ...l, hubs: v }))} color={COLOR.hub} label={`Our offices${hubsMissing ? ` (${hubsMissing} without a known location)` : ""}`} />
          <LayerToggle on={layers.routes} set={(v) => setLayers((l) => ({ ...l, routes: v }))} line label="Connections (straight lines)" />
        </fieldset>
        <div className="flex items-center gap-3 text-muted">
          <span>Records as of {fmtDateTime(loadedAt)}</span>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="size-4 accent-[var(--color-ink)]" /> Refresh every minute</label>
          <button type="button" onClick={refresh} className="btn btn-secondary btn-sm" disabled={refreshing}><RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden /> Refresh</button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(320px,400px)_1fr]">
        <section aria-label="Shipments" className="card order-2 flex max-h-[70svh] min-h-[320px] flex-col overflow-hidden lg:order-1 lg:max-h-[calc(100svh-260px)]">
          <p className="border-b border-line px-4 py-3 text-sm">
            <strong className="t-num">{list.length}</strong> shipment{list.length === 1 ? "" : "s"}
            {unplaced > 0 && <span className="text-muted"> · {unplaced} without coordinates</span>}
            {capped && <span className="text-muted"> · newest {rows.length} loaded; narrow the dates for older ones</span>}
          </p>
          {list.length === 0 ? (
            <p className="t-small p-4">{rows.length ? "No shipments match these filters." : "No shipments in this period."}</p>
          ) : (
            <ul className="flex-1 divide-y divide-line overflow-y-auto" role="listbox" aria-label="Shipments on the map">
              {list.map((r) => {
                const on = r.id === selected;
                return (
                  <li key={r.id} id={`row-${r.id}`} role="option" aria-selected={on}>
                    <button type="button" onClick={() => setSelected(on ? null : r.id)} className={`block w-full px-4 py-3 text-left transition-colors ${on ? "bg-accent-soft/70" : "hover:bg-surface-2/50"}`}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="t-mono text-sm font-semibold">{r.trackingNumber}</span>
                        <ShipmentChip status={r.status} />
                      </span>
                      <span className="mt-1 block truncate text-sm">{r.origin.city} → {r.destination.city}</span>
                      <span className="block truncate text-xs text-muted">
                        {r.customerName} · updated {fmtDate(r.lastEventAt)}
                        {!onMap(r) && " · not on map"}
                        {r.stale && " · no update 3d+"}
                        {r.overdue && " · past ETA"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="relative order-1 h-[58svh] min-h-[380px] overflow-hidden rounded-[var(--radius-lg)] bg-[#e8e4dc] shadow-[0_0_0_1px_var(--color-line)] lg:order-2 lg:h-[calc(100svh-260px)]">
          <div ref={box} className="!absolute inset-0" role="region" aria-label="Operations map" />
          {mapState === "loading" && <div className="skeleton absolute inset-0 !rounded-none" aria-hidden />}
          {mapState === "failed" && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">The map couldn&rsquo;t load. The shipment list still works.</p>}

          {sel && (
            <aside aria-label="Selected shipment" className="absolute left-3 top-3 z-10 w-[min(340px,calc(100%-24px))] rounded-2xl bg-surface p-4 shadow-[0_0_0_1px_var(--color-line),var(--shadow-lift)]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="t-mono font-semibold">{sel.trackingNumber}</p>
                  <p className="t-small t-mono">{sel.reference} · {MODE_LABEL[sel.mode]}</p>
                </div>
                <button type="button" onClick={() => setSelected(null)} className="grid size-8 place-items-center rounded-full hover:bg-surface-2" aria-label="Close"><X className="size-4" /></button>
              </div>
              <div className="mt-2"><ShipmentChip status={sel.status} /></div>
              <dl className="mt-3 space-y-1.5 text-sm">
                <Row k="From" v={`${sel.origin.city}, ${sel.origin.countryName}${located(sel.origin) ? "" : " (no coordinates)"}`} />
                <Row k="To" v={`${sel.destination.city}, ${sel.destination.countryName}${located(sel.destination) ? "" : " (no coordinates)"}`} />
                <Row k="Last seen" v={sel.lastLocation?.label ?? "No located update"} />
                <Row k="Updated" v={fmtDateTime(sel.lastEventAt)} />
                <Row k="ETA" v={sel.deliveredAt ? `Delivered ${fmtDate(sel.deliveredAt)}` : fmtDate(sel.estimatedDelivery)} />
              </dl>
              {route?.id === sel.id && <p className="mt-2 text-xs text-muted">{route.text}</p>}
              <Link href={`/admin/shipments/${sel.id}`} className="btn btn-primary btn-sm mt-3 w-full"><ExternalLink className="size-4" aria-hidden /> Open shipment</Link>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

const pt = (p: { lat: number; lng: number }, properties: Record<string, unknown>): GeoJSON.Feature => ({ type: "Feature", properties, geometry: { type: "Point", coordinates: [p.lng, p.lat] } });

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[72px_1fr] gap-2">
      <dt className="text-muted">{k}</dt>
      <dd className="min-w-0 break-words">{v}</dd>
    </div>
  );
}

function LayerToggle({ on, set, color, label, line }: { on: boolean; set: (v: boolean) => void; color?: string; label: string; line?: boolean }) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="size-4 accent-[var(--color-ink)]" />
      {line ? <span aria-hidden className="w-5 border-t-2 border-dashed border-ink/40" /> : <span aria-hidden className="size-3 rounded-full ring-2 ring-white" style={{ background: color }} />}
      {label}
    </label>
  );
}
