import { useMemo } from "react";
import { popup as createPopup } from "leaflet";
import { useMapEvents } from "react-leaflet";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import {
  colorIndicatorIds,
  getRadioSpec,
  indicators,
  type RadioLayer,
} from "../indicators";
import { useLanguage, type Language } from "../language";
import {
  createRegionIndex,
  locate,
  type AreaGeometry,
  type RegionIndex,
} from "../regions";
import type { RadioBoundaries, SelectedDatasets } from "../types/map";
import { buildMapData } from "../utils/mapData";
import { regionPath, type RegionRef } from "../utils/regionPath";

/**
 * Click anywhere on the map for a popup about the region under the cursor, at
 * the current level of detail, with a link to its full profile.
 */
export default function MapRegionPopup({
  datasets,
  selectedDatasets,
  radioLayer,
}: {
  datasets: DatasetsResult;
  selectedDatasets: SelectedDatasets;
  radioLayer: RadioLayer | null;
}) {
  const { language } = useLanguage();
  const es = language === "es";
  const communas = datasets.communas.data as GeoJSON.FeatureCollection | null;
  const radios = datasets.radios.data as RadioBoundaries | null;

  const communaIndex = useMemo(
    () =>
      communas
        ? createRegionIndex(
            communas.features.map((feature) => ({
              key: Number(feature.properties?.comuna),
              // GeoJSON positions are plain number arrays; the lookup needs pairs.
              geometry: feature.geometry as AreaGeometry,
            })),
          )
        : null,
    [communas],
  );
  const radioIndex = useMemo(
    () =>
      radios && radioLayer
        ? createRegionIndex(
            radios.features.map((feature) => ({
              key: feature.properties.id,
              geometry: feature.geometry as AreaGeometry,
            })),
          )
        : null,
    [radios, radioLayer],
  );
  const radioComuna = useMemo(
    () => new Map((radios?.features ?? []).map((f) => [f.properties.id, f.properties.comuna])),
    [radios],
  );

  useMapEvents({
    click(event) {
      const { lng, lat } = event.latlng;
      const region: RegionRef | null = radioIndex
        ? regionAt(radioIndex, lng, lat, "radio")
        : communaIndex
          ? regionAt(communaIndex, lng, lat, "comuna")
          : null;
      if (!region) return;

      const content = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent =
        region.kind === "comuna"
          ? `Comuna ${region.id}`
          : `${es ? "Radio censal" : "Census radio"} ${region.id} (Comuna ${radioComuna.get(region.id)})`;
      content.appendChild(title);

      for (const line of summaryLines(region, datasets, selectedDatasets, radioLayer, language)) {
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        content.appendChild(paragraph);
      }

      const link = document.createElement("a");
      link.className = "underline";
      link.href = regionPath(region) + (language === "en" ? "?lang=en" : "");
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = es ? "Abrir perfil completo" : "Open full profile";
      const linkLine = document.createElement("p");
      linkLine.className = "mt-2";
      linkLine.appendChild(link);
      content.appendChild(linkLine);

      createPopup({ maxWidth: 320 })
        .setLatLng(event.latlng)
        .setContent(content)
        .openOn(event.target);
    },
  });

  return null;
}

function regionAt(
  index: RegionIndex<string | number>,
  lng: number,
  lat: number,
  kind: RegionRef["kind"],
): RegionRef | null {
  const id = locate(index, lng, lat);
  if (id === null) return null;
  return kind === "comuna" ? { kind, id: Number(id) } : { kind, id: String(id) };
}

/** Short summary of the selected layers for one region; the same wording as hover. */
function summaryLines(
  region: RegionRef,
  datasets: DatasetsResult,
  selectedDatasets: SelectedDatasets,
  radioLayer: RadioLayer | null,
  language: Language,
): string[] {
  if (region.kind === "radio") {
    if (!radioLayer) return [];
    const spec = getRadioSpec(radioLayer);
    const entry = (datasets[spec.datasetKey]?.data as Record<string, unknown> | null)?.[region.id];
    return entry === undefined
      ? [language === "es" ? "Sin datos" : "No data"]
      : spec.describe(entry, language);
  }
  const mapData = buildMapData(datasets);
  return colorIndicatorIds
    .filter((id) => selectedDatasets[id])
    .map((id) => indicators[id].tooltip(mapData, String(region.id), language));
}
