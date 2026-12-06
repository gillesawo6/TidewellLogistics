"use client";
import { RouteMap, type MapPoint } from "./RouteMap";
/** Server components can't pass callbacks; this wrapper renders a static route map from plain data. */
export function StaticRouteMap(props: { points: MapPoint[]; mode?: "air" | "sea" | "road" | "express" | null; className?: string }) {
  return <RouteMap {...props} />;
}
