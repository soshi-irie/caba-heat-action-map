import {
  elderlyPopulationColor,
  getElderlyPopulationOpacity,
} from "../population-scale";
import {
  getLandsatOpacity,
  surfaceTemperatureScale,
  vegetationScale,
} from "../landsat-scale";
import { greenSpaceScale } from "../green-space-scale";
import { hospitalRateScale } from "./hospitalRate";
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

  const percentage = mapData.elderlyPercentage?.[id];
  const measurement =
    activeColor === "surfaceTemperature"
      ? mapData.surfaceTemperature?.comunas[id]?.surface_temperature_c
      : activeColor === "vegetation"
        ? mapData.vegetation?.comunas[id]?.ndvi
        : undefined;

  const scale =
    activeColor === "surfaceTemperature"
      ? surfaceTemperatureScale
      : vegetationScale;

  const greenSpace = mapData.greenSpace?.find(
    (record) => String(record.comuna) === id,
  )?.green_space_hectares_per_1000_inhabitants;
  const value =
    activeColor === "elderlyPercentage"
      ? percentage
      : activeColor === "greenSpace"
        ? greenSpace
        : activeColor === "hospitalRate"
          ? mapData.hospitalRate?.[id]?.per100000
          : measurement?.mean;

  return {
    className: "comuna-boundary",
    color: "#2563eb",
    weight: 2,
    fillColor:
      activeColor !== "none"
        ? value == null
          ? "#e4e4e7"
          : activeColor === "elderlyPercentage"
            ? elderlyPopulationColor
            : activeColor === "greenSpace"
              ? greenSpaceScale.color
              : activeColor === "hospitalRate"
                ? hospitalRateScale.color
                : scale.color
        : "#2563eb",
    fillOpacity:
      activeColor !== "none"
        ? value == null
          ? 0.7
          : activeColor === "elderlyPercentage"
            ? getElderlyPopulationOpacity(value)
            : activeColor === "greenSpace"
              ? getLandsatOpacity(value, greenSpaceScale)
              : activeColor === "hospitalRate"
                ? getLandsatOpacity(value, hospitalRateScale)
                : getLandsatOpacity(value, scale)
        : 0.05,
  };
}
