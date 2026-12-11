import { colorIndicatorIds, indicators } from "../indicators";
import type { MapData, SelectedDatasets } from "../types/map";
import type { Language } from "../language";

/**
 * Creates a tooltip element showing comuna data based on selected datasets.
 * Each selected color indicator contributes the line its registry entry defines.
 *
 * @param {string | number} comuna - The comuna ID
 * @param {MapData} mapData - Object containing all map datasets
 * @param {SelectedDatasets} selectedDatasets - Flags controlling which data to display
 * @returns {HTMLSpanElement} DOM element ready to be added to a Leaflet layer
 */
export function createComunaTooltip(
  comuna: string | number,
  mapData: MapData,
  selectedDatasets: SelectedDatasets,
  language: Language = "es",
): HTMLSpanElement {
  const details = colorIndicatorIds
    .filter((id) => selectedDatasets[id])
    .map((id) => indicators[id].tooltip(mapData, String(comuna), language));

  const tooltip = document.createElement("span");
  tooltip.innerHTML = `Comuna ${comuna}${details.length ? `:<br>${details.join("<br>")}` : ""}`;
  return tooltip;
}
