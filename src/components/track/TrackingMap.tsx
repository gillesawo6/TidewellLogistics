"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { GeoJSONSource, LngLatBoundsLike, Map as MLMap, MapMouseEvent, Popup } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Maximize2, Route } from "lucide-react";
import { WORKER_URL, arc, greatCircleKm } from "@/components/map/RouteMap";
import { MODE_LABEL, type Mode, type ShipmentStatus } from "@/lib/domain";
import { useJourney, type PublicEvent } from "./Journey";

/**
 * OpenFreeMap vector basemaps (OpenStreetMap data, OpenMapTiles schema): free for commercial use, no API key,
 * no view limits, per openfreemap.org. Liberty is the detailed style; Positron the quiet one.
 */
const STYLES = {
  detailed: { label: "Detailed", url: "https://tiles.openfreemap.org/styles/liberty" },
  light: { label: "Light", url: "https://tiles.openfreemap.org/styles/positron" },
} as const;
type StyleKey = keyof typeof STYLES;

const C = { origin: "#0e1726", destination: "#b8532a", checkpoint: "#1f4e5f", travelled: "#b8532a", remaining: "#0e1726" };
type Pt = { lat: number; lng: number };
type Place = { city: string; countryName: string; lat: number | null; lng: number | null };
const ok = (p: { lat: number | null; lng: number | null } | null | undefined): p is Pt => !!p && p.lat != null && p.lng != null && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
const same = (a: Pt, b: Pt) => Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lng - b.lng) < 1e-4;
const fmt = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso)) + " UTC";

export type RouteNote = { kind: "road" | "air" | "approx" | "none"; text: string; km: number | null };

/**
 * The shipment's journey on a map: origin, destination, every tracking event that resolved to a place, and the
 * latest recorded location. The travelled part runs through the recorded checkpoints in time order; for road
 * freight each leg is routed on the road network (OSRM), for air it is a great-circle arc, and for sea a straight
 * connection labelled as approximate (there is no maritime routing data). The remaining leg to the destination is
 * dashed. Nothing is placed without coordinates from the records.
 */
export function TrackingMap({
  origin, destination, events, mode, status, lastLocation, onRoute, onSnapshot,
}: {
  origin: Place;
  destination: Place;
  events: PublicEvent[];
  mode: Mode;
  status: ShipmentStatus;
  lastLocation: { label: string; lat: number; lng: number } | null;
  onRoute?: (n: RouteNote) => void;
  /** A PNG of the map, refreshed before printing, so the printed dossier has a real map. */
  onSnapshot?: (dataUrl: string | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const popup = useRef<Popup | null>(null);
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [slow, setSlow] = useState(false);
  const [styleKey, setStyleKey] = useState<StyleKey>("detailed");
  const [show, setShow] = useState({ route: true, checkpoints: true });
  /** Bumped each time a style finishes loading, so the data is pushed into the fresh sources. */
  const [styleGen, setStyleGen] = useState(0);
  const appliedStyle = useRef<StyleKey>("detailed");
  const { sel, select } = useJourney();
  const selectRef = useRef(select);
  selectRef.current = select;

  /* ── Geometry from the records ── */
  const geo = useMemo(() => {
    const chrono = [...events].sort((a, b) => a.at.localeCompare(b.at));
    // One checkpoint per distinct place, carrying every event recorded there.
    const checkpoints: { pt: Pt; label: string; events: PublicEvent[] }[] = [];
    for (const e of chrono) {
      if (!ok(e)) continue;
      const hit = checkpoints.find((c) => same(c.pt, e));
      if (hit) hit.events.push(e);
      else checkpoints.push({ pt: { lat: e.lat, lng: e.lng }, label: e.location ?? "", events: [e] });
    }
    const o = ok(origin) ? { lat: origin.lat, lng: origin.lng } : null;
    const d = ok(destination) ? { lat: destination.lat, lng: destination.lng } : null;
    const latest = ok(lastLocation) ? { lat: lastLocation.lat, lng: lastLocation.lng } : null;
    // The path actually recorded: origin, then located events in time order (consecutive repeats removed).
    const path: Pt[] = [];
    const push = (p: Pt | null) => { if (p && !(path.length && same(path[path.length - 1], p))) path.push(p); };
    push(o);
    chrono.forEach((e) => ok(e) && push({ lat: e.lat, lng: e.lng }));
    const arrived = status === "delivered";
    if (arrived) push(d);
    const tail = path[path.length - 1] ?? null;
    const remaining = !arrived && status !== "cancelled" && tail && d && !same(tail, d) ? [tail, d] : null;
    return { checkpoints, o, d, latest, path, remaining };
  }, [events, origin, destination, lastLocation, status]);

  const all: Pt[] = useMemo(() => [geo.o, geo.d, geo.latest, ...geo.checkpoints.map((c) => c.pt)].filter(Boolean) as Pt[], [geo]);

  /* ── Lazy start: only when the map is about to be seen ── */
  useEffect(() => {
    const el = box.current;
    if (!el || visible) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setVisible(true); io.disconnect(); } }, { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  // Frame what is drawn: the lines (whose longitudes are unwrapped across the date line) as well as the points,
  // so a route that crosses the Pacific is framed across the Pacific, not the long way round.
  const frameRef = useRef<[number, number][]>([]);
  const fit = useCallback(async (duration = 800) => {
    const m = map.current;
    if (!m || !all.length) return;
    const ml = await import("maplibre-gl");
    if (all.length === 1) return m.flyTo({ center: [all[0].lng, all[0].lat], zoom: 9, duration });
    const coords: [number, number][] = frameRef.current.length ? frameRef.current : all.map((p) => [p.lng, p.lat]);
    const b = new ml.LngLatBounds();
    coords.forEach((c) => b.extend(c));
    const w = box.current?.clientWidth ?? 600;
    const pad = Math.max(40, Math.min(90, w / 7));
    m.fitBounds(b as LngLatBoundsLike, { padding: pad, maxZoom: 10, duration });
  }, [all]);

  /* ── Layers (re-added after a style change) ── */
  const addLayers = useCallback((m: MLMap) => {
    const add = (id: string) => { if (!m.getSource(id)) m.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: [] } }); };
    ["travelled", "remaining", "points"].forEach(add);
    if (!m.getLayer("remaining")) m.addLayer({ id: "remaining", type: "line", source: "remaining", paint: { "line-color": C.remaining, "line-width": 2, "line-opacity": 0.55, "line-dasharray": [2, 2] }, layout: { "line-cap": "round" } });
    if (!m.getLayer("travelled-glow")) m.addLayer({ id: "travelled-glow", type: "line", source: "travelled", paint: { "line-color": C.travelled, "line-width": 9, "line-opacity": 0.18, "line-blur": 4 }, layout: { "line-cap": "round", "line-join": "round" } });
    if (!m.getLayer("travelled")) m.addLayer({ id: "travelled", type: "line", source: "travelled", paint: { "line-color": C.travelled, "line-width": 3.2 }, layout: { "line-cap": "round", "line-join": "round" } });
    if (!m.getLayer("travelled-approx")) m.addLayer({ id: "travelled-approx", type: "line", source: "travelled", filter: ["==", ["get", "approx"], true], paint: { "line-color": "#fff", "line-width": 1.2, "line-dasharray": [1, 3] } });
    if (!m.getLayer("pt-halo")) m.addLayer({ id: "pt-halo", type: "circle", source: "points", filter: ["any", ["get", "latest"], ["get", "sel"]], paint: { "circle-radius": 16, "circle-color": ["case", ["get", "sel"], C.destination, C.checkpoint], "circle-opacity": 0.18 } });
    if (!m.getLayer("pt")) m.addLayer({
      id: "pt", type: "circle", source: "points",
      paint: {
        "circle-radius": ["match", ["get", "kind"], "checkpoint", 6, 8],
        "circle-color": ["match", ["get", "kind"], "origin", C.origin, "destination", C.destination, C.checkpoint],
        "circle-stroke-width": ["case", ["get", "sel"], 3.5, 2.5],
        "circle-stroke-color": ["case", ["get", "sel"], C.destination, "#ffffff"],
      },
    });
    if (!m.getLayer("pt-label")) m.addLayer({
      id: "pt-label", type: "symbol", source: "points", filter: ["!=", ["get", "kind"], "checkpoint"],
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-offset": [0, 1.3], "text-anchor": "top", "text-allow-overlap": false },
      paint: { "text-color": "#0e1726", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
    });
  }, []);

  /* ── Create the map once it is near the viewport ── */
  useEffect(() => {
    if (!visible || map.current) return;
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;
    setState("loading");
    (async () => {
      try {
        const ml = await import("maplibre-gl");
        if (ml.getWorkerUrl() !== WORKER_URL) ml.setWorkerUrl(WORKER_URL);
        if (cancelled || !box.current) return;
        const m = new ml.Map({
          container: box.current,
          style: STYLES.detailed.url,
          center: all[0] ? [all[0].lng, all[0].lat] : [0, 20],
          zoom: all.length ? 3 : 1,
          attributionControl: { compact: true },
          cooperativeGestures: true,
          canvasContextAttributes: { preserveDrawingBuffer: true },
        });
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        m.addControl(new ml.FullscreenControl(), "top-right");
        m.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-left");
        m.on("error", (e) => console.warn("[tracking-map]", e.error?.message));
        // Slow is not broken: after 12 s say so, but keep loading. Only a style error is a failure.
        timeout = setTimeout(() => { if (!cancelled && !m.loaded()) setSlow(true); }, 12_000);
        m.on("error", (e) => {
          const msg = String(e.error?.message ?? "");
          if (!m.isStyleLoaded() && /style|Failed to fetch/i.test(msg)) setState((s) => (s === "loading" ? "failed" : s));
        });
        m.on("style.load", () => { addLayers(m); setStyleGen((g) => g + 1); });
        m.once("load", () => {
          if (cancelled) return;
          clearTimeout(timeout);
          addLayers(m);
          setSlow(false);
          setState("ready");
        });
        m.on("click", "pt", (e: MapMouseEvent & { features?: GeoJSON.Feature[] }) => {
          const p = e.features?.[0]?.properties;
          if (p?.event) selectRef.current(String(p.event), "map");
          else if (p) showPopup(m, ml, e.lngLat, String(p.popup ?? ""));
        });
        m.on("mouseenter", "pt", () => (m.getCanvas().style.cursor = "pointer"));
        m.on("mouseleave", "pt", () => (m.getCanvas().style.cursor = ""));
        const ro = new ResizeObserver(() => m.resize());
        ro.observe(box.current);
        m.once("remove", () => ro.disconnect());
        map.current = m;
      } catch (e) {
        console.error("[tracking-map]", e);
        if (!cancelled) setState("failed");
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  useEffect(() => () => { popup.current?.remove(); map.current?.remove(); map.current = null; }, []);

  const showPopup = (m: MLMap, ml: typeof import("maplibre-gl"), at: { lng: number; lat: number }, html: string) => {
    popup.current?.remove();
    const el = document.createElement("div");
    el.className = "tw-popup";
    el.innerHTML = html;
    popup.current = new ml.Popup({ offset: 14, maxWidth: "280px" }).setLngLat([at.lng, at.lat]).setDOMContent(el).addTo(m);
  };

  /* ── Route lines ── */
  const [legs, setLegs] = useState<{ coords: [number, number][]; approx: boolean }[]>([]);
  useEffect(() => {
    if (state !== "ready") return;
    let cancelled = false;
    (async () => {
      const pairs = geo.path.slice(1).map((p, i) => [geo.path[i], p] as const).slice(0, 10);
      let roadKm = 0, roadOk = 0;
      const out: { coords: [number, number][]; approx: boolean }[] = [];
      for (const [a, b] of pairs) {
        if (mode === "road" || mode === "express") {
          try {
            const r = await fetch(`/api/geo/route?from=${a.lat},${a.lng}&to=${b.lat},${b.lng}`).then((x) => x.json());
            if (r.ok) { out.push({ coords: r.coordinates, approx: false }); roadKm += r.distanceKm; roadOk++; continue; }
          } catch { /* fall through to a straight, labelled leg */ }
        }
        out.push({ coords: arc(a, b, 48), approx: mode !== "air" });
      }
      if (cancelled) return;
      setLegs(out);
      const rem = geo.remaining ? arc(geo.remaining[0], geo.remaining[1], 48) : [];
      // Join the pieces end to end so their unwrapped longitudes stay continuous.
      const chain = [...out.flatMap((l) => l.coords), ...rem];
      frameRef.current = chain.length ? chain : all.map((p) => [p.lng, p.lat]);
      fit(0);
      const straightKm = geo.o && geo.d ? greatCircleKm(geo.o, geo.d) : null;
      if (!geo.o || !geo.d) onRoute?.({ kind: "none", text: "Only one end of this shipment has a mapped location.", km: null });
      else if (roadOk && roadOk === pairs.length) onRoute?.({ kind: "road", text: `Recorded legs follow the road network (OSRM, OpenStreetMap), ${roadKm.toLocaleString("en-GB")} km so far.`, km: roadKm });
      else if (mode === "air") onRoute?.({ kind: "air", text: `Great-circle line between recorded points, ${straightKm?.toLocaleString("en-GB")} km origin to destination. Not the flight path.`, km: straightKm });
      else onRoute?.({ kind: "approx", text: `Approximate straight connections between recorded points, ${straightKm?.toLocaleString("en-GB")} km origin to destination. Not the ${mode === "sea" ? "vessel's" : "actual"} route.`, km: straightKm });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, geo, mode]);

  /* ── Push data to the map ── */
  useEffect(() => {
    const m = map.current;
    if (!m || state !== "ready") return;
    const selEvent = sel.id ? events.find((e) => e.id === sel.id) : null;
    const pts: GeoJSON.Feature[] = [];
    const add = (p: Pt, props: Record<string, unknown>) => pts.push({ type: "Feature", properties: props, geometry: { type: "Point", coordinates: [p.lng, p.lat] } });
    if (show.checkpoints) {
      geo.checkpoints.forEach((c) => {
        if ((geo.o && same(c.pt, geo.o)) || (geo.d && same(c.pt, geo.d))) return;
        const isSel = !!selEvent && c.events.some((e) => e.id === selEvent.id);
        const last = c.events[c.events.length - 1];
        add(c.pt, { kind: "checkpoint", event: isSel ? selEvent!.id : last.id, sel: isSel, latest: !!geo.latest && same(c.pt, geo.latest) });
      });
    }
    const atOrigin = geo.checkpoints.find((c) => geo.o && same(c.pt, geo.o));
    const atDest = geo.checkpoints.find((c) => geo.d && same(c.pt, geo.d));
    const selAt = (c?: { events: PublicEvent[] }) => !!selEvent && !!c?.events.some((e) => e.id === selEvent.id);
    if (geo.o) add(geo.o, { kind: "origin", name: origin.city, sel: selAt(atOrigin), latest: !!geo.latest && same(geo.o, geo.latest), ...(atOrigin ? { event: selAt(atOrigin) ? selEvent!.id : atOrigin.events[atOrigin.events.length - 1].id } : { popup: popupHtml("Origin", `${origin.city}, ${origin.countryName}`, []) }) });
    if (geo.d) add(geo.d, { kind: "destination", name: destination.city, sel: selAt(atDest), latest: !!geo.latest && same(geo.d, geo.latest), ...(atDest ? { event: selAt(atDest) ? selEvent!.id : atDest.events[atDest.events.length - 1].id } : { popup: popupHtml("Destination", `${destination.city}, ${destination.countryName}`, []) }) });
    (m.getSource("points") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: pts });
    (m.getSource("travelled") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: show.route ? legs.map((l) => ({ type: "Feature", properties: { approx: l.approx }, geometry: { type: "LineString", coordinates: l.coords } })) : [],
    });
    (m.getSource("remaining") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: show.route && geo.remaining ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: arc(geo.remaining[0], geo.remaining[1], 48) } }] : [],
    });
  }, [state, geo, legs, show, sel.id, events, origin, destination, styleGen]);


  /* ── Selection → camera and popup ── */
  useEffect(() => {
    const m = map.current;
    if (!m || state !== "ready" || !sel.id) { popup.current?.remove(); return; }
    const e = events.find((x) => x.id === sel.id);
    if (!e || !ok(e)) return;
    (async () => {
      const ml = await import("maplibre-gl");
      if (sel.source === "list") m.flyTo({ center: [e.lng, e.lat], zoom: Math.max(m.getZoom(), 6), duration: 900 });
      showPopup(m, ml, { lng: e.lng, lat: e.lat }, popupHtml(e.title, e.location ?? "", [e]));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, state]);

  // Style switch keeps the data: layers are re-added on style.load and the data effect re-runs via styleKey.
  useEffect(() => {
    const m = map.current;
    if (!m || state !== "ready" || appliedStyle.current === styleKey) return;
    appliedStyle.current = styleKey;
    m.setStyle(STYLES[styleKey].url);
  }, [styleKey, state]);

  // A fresh image of the map for the printed dossier.
  useEffect(() => {
    if (!onSnapshot) return;
    // flushSync: the print layout is computed right after beforeprint, so the image must be in the DOM by then.
    const take = () => {
      let url: string | null = null;
      try { url = map.current && state === "ready" ? map.current.getCanvas().toDataURL("image/png") : null; } catch { url = null; }
      flushSync(() => onSnapshot(url));
    };
    window.addEventListener("beforeprint", take);
    return () => window.removeEventListener("beforeprint", take);
  }, [onSnapshot, state]);

  return (
    <div className="relative h-[380px] overflow-hidden rounded-[var(--radius-lg)] bg-[#e8e4dc] shadow-[0_0_0_1px_var(--color-line)] sm:h-[440px] lg:h-[520px]">
      <div ref={box} className="!absolute inset-0" role="region" aria-label={`Map of the shipment from ${origin.city} to ${destination.city}`} />
      {(state === "idle" || state === "loading") && <div className="skeleton absolute inset-0 !rounded-none" aria-hidden />}
      {state === "loading" && slow && <p role="status" className="absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full bg-surface px-3 py-1.5 text-xs text-muted shadow-[0_0_0_1px_var(--color-line)]">The map is taking longer than usual to load…</p>}
      {state === "failed" && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">The map couldn&rsquo;t load just now. The route details are listed below the map.</p>
      )}
      {state === "ready" && (
        <>
          <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-1.5">
            <div className="flex overflow-hidden rounded-lg bg-surface text-xs font-semibold shadow-[0_0_0_1px_var(--color-line),0_2px_6px_-2px_rgb(14_23_38/0.2)]" role="group" aria-label="Map style">
              {(Object.keys(STYLES) as StyleKey[]).map((k) => (
                <button key={k} type="button" aria-pressed={styleKey === k} onClick={() => setStyleKey(k)} className={`px-2.5 py-1.5 ${styleKey === k ? "bg-ink text-white" : "text-ink-2 hover:bg-surface-2"}`}>{STYLES[k].label}</button>
              ))}
            </div>
            <button type="button" onClick={() => fit()} className="flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-2 shadow-[0_0_0_1px_var(--color-line),0_2px_6px_-2px_rgb(14_23_38/0.2)] hover:text-ink">
              <Maximize2 aria-hidden className="size-3.5" /> Fit route
            </button>
          </div>
          <div className="absolute bottom-8 right-2 z-10 max-w-[170px] rounded-xl bg-surface/95 p-2 text-[11px] sm:right-3 sm:max-w-[220px] sm:p-3 sm:text-xs shadow-[0_0_0_1px_var(--color-line),0_4px_12px_-4px_rgb(14_23_38/0.25)]">
            <p className="mb-1.5 font-semibold">{MODE_LABEL[mode]}</p>
            <ul className="space-y-1">
              <Key color={C.origin} label="Origin" />
              <Key color={C.destination} label="Destination" />
              {geo.checkpoints.length > 0 && <Key color={C.checkpoint} label="Recorded checkpoint" />}
              {legs.length > 0 && <li className="flex items-center gap-2"><span aria-hidden className="w-4 border-t-[3px] border-accent" /> Journey so far</li>}
              {geo.remaining && <li className="flex items-center gap-2"><span aria-hidden className="w-4 border-t-2 border-dashed border-ink/60" /> Still to go (straight line)</li>}
            </ul>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2">
              <label className="flex items-center gap-1"><input type="checkbox" className="size-3.5 accent-[var(--color-ink)]" checked={show.route} onChange={(e) => setShow((s) => ({ ...s, route: e.target.checked }))} /><Route aria-hidden className="size-3" /> Route</label>
              <label className="flex items-center gap-1"><input type="checkbox" className="size-3.5 accent-[var(--color-ink)]" checked={show.checkpoints} onChange={(e) => setShow((s) => ({ ...s, checkpoints: e.target.checked }))} /> Checkpoints</label>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return <li className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full ring-2 ring-white" style={{ background: color }} /> {label}</li>;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
function popupHtml(title: string, place: string, evs: PublicEvent[]) {
  const rows = evs.map((e) => `<p style="margin:4px 0 0;color:#5b6472">${esc(fmt(e.at))}${e.description ? ` · ${esc(e.description)}` : ""}</p>`).join("");
  return `<div style="font:500 13px/1.4 var(--font-geist),system-ui;color:#0e1726"><strong>${esc(title)}</strong>${place ? `<p style="margin:2px 0 0">${esc(place)}</p>` : ""}${rows}</div>`;
}
