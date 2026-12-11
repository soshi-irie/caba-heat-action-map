import { indicators, scaleOpacity } from "../indicators";
import type { MapColorLayer, MapData } from "../types/map";

/**
 * Calculates the GeoJSON styling for a comuna based on the active color layer.
 *
 * @param {GeoJSON.Feature} feature - The GeoJSON feature representing a comuna
 * @param {MapData} mapData - Object containing all map datasets
 * @param {MapColorLayer} activeColor - The currently active color layer
 * @returns {L.GeoJSONOptions["style"]} Leaflet style configuration object
 */
export function getComunaStyle(
  feature: GeoJSON.Feature,
  mapData: MapData,
  activeColor: MapColorLayer,
) {
  const comuna: unknown = feature?.properties?.comuna;
  const id =
    typeof comuna === "number" || typeof comuna === "string"
      ? String(comuna)
      : "";

  const indicator = activeColor === "none" ? null : indicators[activeColor];
  const value = indicator?.comunaValue(mapData, id) ?? null;

  return {
    className: "comuna-boundary",
    color: "#2563eb",
    weight: 2,
    fillColor: !indicator
      ? "#2563eb"
      : value == null
        ? "#e4e4e7"
        : indicator.scale.color,
    fillOpacity: !indicator
      ? 0.05
      : value == null
        ? 0.7
        : scaleOpacity(indicator.scale, value),
  };
}
