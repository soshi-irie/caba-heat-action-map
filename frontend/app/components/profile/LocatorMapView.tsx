"use client";

import { geoJSON } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useMemo } from "react";
import { GeoJSON, MapContainer, TileLayer } from "react-leaflet";

export default function LocatorMapView({
  region,
  comuna,
}: {
  region: GeoJSON.Feature | null;
  comuna: GeoJSON.Feature | null;
}) {
  // Frame the comuna, so a radio is shown in its context.
  const bounds = useMemo(() => {
    const frame = comuna ?? region;
    return frame ? geoJSON(frame).getBounds() : null;
  }, [comuna, region]);
  if (!bounds) return null;

  return (
    <MapContainer
      bounds={bounds}
      boundsOptions={{ padding: [12, 12] }}
      scrollWheelZoom={false}
      className="h-72 w-full rounded border border-zinc-300"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {comuna && (
        <GeoJSON
          data={comuna}
          style={{ color: "#2563eb", weight: 2, fillOpacity: 0.05 }}
        />
      )}
      {region && (
        <GeoJSON
          data={region}
          style={{ color: "#b45309", weight: 1, fillColor: "#b45309", fillOpacity: 0.6 }}
        />
      )}
    </MapContainer>
  );
}
