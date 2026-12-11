"use client";

import dynamic from "next/dynamic";

// Leaflet needs a browser, so the map itself is loaded client-side only.
const LocatorMapView = dynamic(() => import("./LocatorMapView"), {
  ssr: false,
  loading: () => <div className="h-72 w-full rounded border border-zinc-300" />,
});

/** Small map showing where the region sits: its comuna, and the region itself when it is a radio. */
export default function LocatorMap(props: {
  region: GeoJSON.Feature | null;
  comuna: GeoJSON.Feature | null;
}) {
  return <LocatorMapView {...props} />;
}
