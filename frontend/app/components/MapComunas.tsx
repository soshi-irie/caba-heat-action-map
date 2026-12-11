import { GeoJSON } from "react-leaflet";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import type { MapColorLayer, SelectedDatasets } from "../types/map";
import { buildMapData } from "../utils/mapData";
import { getComunaStyle } from "../utils/comunaStyles";
import { createComunaTooltip } from "../utils/tooltipFormatters";
import { useLanguage } from "../language";

export default function MapComunas({
  datasets,
  selectedDatasets,
  colorLayer,
  outlineOnly,
}: {
  datasets: DatasetsResult;
  selectedDatasets: SelectedDatasets;
  colorLayer: MapColorLayer;
  /** Draw only the borders, letting layers underneath receive the mouse. */
  outlineOnly: boolean;
}) {
  const { language } = useLanguage();
  const comunas = datasets.communas.data as GeoJSON.FeatureCollection | null;
  const mapData = buildMapData(datasets);
  const activeColor =
    colorLayer !== "none" && selectedDatasets[colorLayer] ? colorLayer : "none";

  if (!comunas) return null;

  return (
    <GeoJSON
      key={JSON.stringify([
        selectedDatasets,
        activeColor,
        language,
        outlineOnly,
      ])}
      data={comunas}
      interactive={!outlineOnly}
      style={(feature) => ({
        ...getComunaStyle(
          feature as GeoJSON.Feature,
          mapData,
          outlineOnly ? "none" : activeColor,
        ),
        ...(outlineOnly && { fillOpacity: 0 }),
      })}
      onEachFeature={(feature, layer) => {
        if (outlineOnly) return;
        const comuna: unknown = feature.properties?.comuna;
        if (typeof comuna === "number" || typeof comuna === "string") {
          layer.bindTooltip(
            createComunaTooltip(comuna, mapData, selectedDatasets, language),
          );
        }
      }}
    />
  );
}
