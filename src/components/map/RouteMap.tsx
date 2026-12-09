"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MLMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

/** Served from public/ (copied by scripts/copy-map-worker.mjs); MapLibre cannot find it inside the bundle. */
export const WORKER_URL = "/vendor/maplibre-gl-worker.mjs";

export type MapPoint = { lat: number; lng: number; label: string; kind: "origin" | "destination" | "office" | "event" };

/** CARTO's free basemap styles (vector tiles, OpenStreetMap data). Attribution is drawn by the style. */
export const STYLE = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";

const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;
export function greatCircleKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Points along the great circle, so long legs curve the way they do on a globe. */
export function arc(a: { lat: number; lng: number }, b: { lat: number; lng: number }, n = 64): [number, number][] {
  const [φ1, λ1, φ2, λ2] = [rad(a.lat), rad(a.lng), rad(b.lat), rad(b.lng)];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (d === 0) return [[a.lng, a.lat]];
  const out: [number, number][] = [];
  let prevLng: number | null = null;
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    let lng = (Math.atan2(y, x) * 180) / Math.PI;
    const lat = (Math.atan2(z, Math.sqrt(x * x + y * y)) * 180) / Math.PI;
    if (prevLng !== null) while (lng - prevLng > 180) lng -= 360;
    if (prevLng !== null) while (prevLng - lng > 180) lng += 360;
    prevLng = lng;
    out.push([lng, lat]);
  }
  return out;
}

function markerEl(kind: MapPoint["kind"], label: string) {
  const el = document.createElement("div");
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", label);
  const color = kind === "destination" ? "#b8532a" : kind === "event" ? "#1f4e5f" : "#0e1726";
  el.innerHTML = `<div style="display:flex;align-items:center;gap:8px;transform:translateY(-4px)">
    <span style="width:16px;height:16px;border-radius:99px;background:${color};box-shadow:0 0 0 4px #fff,0 4px 12px rgba(14,23,38,.35)"></span>
    <span style="font:600 12px/1 var(--font-geist),system-ui;background:rgba(255,255,255,.92);color:#0e1726;padding:6px 9px;border-radius:99px;box-shadow:0 0 0 1px rgba(14,23,38,.08),0 4px 10px -4px rgba(14,23,38,.3);white-space:nowrap">${label.replace(/</g, "&lt;")}</span>
  </div>`;
  return el;
}

/**
 * Interactive CARTO map with distinct origin/destination markers.
 * Road legs use real OSRM routing; other modes show a straight great-circle line, labelled as such.
 */
export function RouteMap({
  points, mode, className = "h-[420px]", interactive = true, onRouteInfo,
}: {
  points: MapPoint[];
  mode?: "air" | "sea" | "road" | "express" | null;
  className?: string;
  interactive?: boolean;
  onRouteInfo?: (info: { kind: "road"; km: number; source: string } | { kind: "straight"; km: number } | { kind: "none"; reason: string } | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ml = await import("maplibre-gl");
        if (ml.getWorkerUrl() !== WORKER_URL) ml.setWorkerUrl(WORKER_URL);
        if (cancelled || !box.current) return;
        const m = new ml.Map({
          container: box.current,
          style: STYLE,
          center: [-2, 42],
          zoom: 2.2,
          attributionControl: { compact: true },
          cooperativeGestures: true,
          interactive,
        });
        if (interactive) m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        m.on("load", () => !cancelled && setReady(true));
        m.on("error", (e) => console.warn("[map]", e.error?.message));
        map.current = m;
      } catch {
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, [interactive]);

  const key = JSON.stringify(points) + mode;
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    let cancelled = false;
    (async () => {
      const ml = await import("maplibre-gl");
      markers.current.forEach((x) => x.remove());
      markers.current = points.map((p) => new ml.Marker({ element: markerEl(p.kind, p.label), anchor: "left", offset: [-8, 0] }).setLngLat([p.lng, p.lat]).addTo(m));

      for (const id of ["route-line", "route-casing"]) if (m.getLayer(id)) m.removeLayer(id);
      if (m.getSource("route")) m.removeSource("route");

      const o = points.find((p) => p.kind === "origin");
      const d = points.find((p) => p.kind === "destination");
      const bounds = new ml.LngLatBounds();
      points.forEach((p) => bounds.extend([p.lng, p.lat]));

      if (o && d) {
        let coords: [number, number][] | null = null;
        let dashed = true;
        if (mode === "road") {
          try {
            const r = await fetch(`/api/geo/route?from=${o.lat},${o.lng}&to=${d.lat},${d.lng}`).then((x) => x.json());
            if (r.ok) {
              coords = r.coordinates;
              dashed = false;
              onRouteInfo?.({ kind: "road", km: r.distanceKm, source: r.source });
            } else onRouteInfo?.({ kind: "none", reason: r.reason ?? "No road route available." });
          } catch {
            onRouteInfo?.({ kind: "none", reason: "Routing service unavailable." });
          }
        }
        if (!coords) {
          coords = arc(o, d);
          if (mode !== "road") onRouteInfo?.({ kind: "straight", km: greatCircleKm(o, d) });
        }
        if (cancelled) return;
        coords.forEach((c) => bounds.extend(c));
        m.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
        m.addLayer({ id: "route-casing", type: "line", source: "route", paint: { "line-color": "#ffffff", "line-width": 6, "line-opacity": 0.9 }, layout: { "line-cap": "round", "line-join": "round" } });
        m.addLayer({
          id: "route-line", type: "line", source: "route",
          paint: { "line-color": "#0e1726", "line-width": 2.5, ...(dashed ? { "line-dasharray": [2, 2] } : {}) },
          layout: { "line-cap": "round", "line-join": "round" },
        });
      } else onRouteInfo?.(null);

      if (points.length === 1) m.flyTo({ center: [points[0].lng, points[0].lat], zoom: 10, duration: 900 });
      else if (points.length > 1) m.fitBounds(bounds, { padding: { top: 60, bottom: 60, left: 60, right: 140 }, maxZoom: 9, duration: 900 });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  return (
    <div className={`relative overflow-hidden rounded-[var(--radius-lg)] bg-[#e8e4dc] shadow-[0_0_0_1px_var(--color-line)] ${className}`}>
      <div ref={box} className="!absolute inset-0" aria-label="Map" role="region" />
      {!ready && !failed && <div className="skeleton absolute inset-0 !rounded-none" aria-hidden />}
      {failed && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">The map couldn&rsquo;t load. Locations are listed beside it.</p>}
    </div>
  );
}
