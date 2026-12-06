import { GeoJSON } from "react-leaflet";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import type {
  GreenSpaceData,
  HospitalRateData,
  MapColorLayer,
  MapData,
  PopulationData,
  SelectedDatasets,
  StreetTreeGrid,
  SurfaceTemperatureData,
  VegetationData,
} from "../types/map";
import { getComunaStyle } from "../utils/comunaStyles";
import { createComunaTooltip } from "../utils/tooltipFormatters";

export default function MapComunas({
  datasets,
  selectedDatasets,
  colorLayer,
}: {
  datasets: DatasetsResult;
  selectedDatasets: SelectedDatasets;
  colorLayer: MapColorLayer;
}) {
  const comunas = datasets.communas.data as GeoJSON.FeatureCollection | null;
  const mapData: MapData = {
    elderlyPercentage: datasets.elderly.data as PopulationData | null,
    surfaceTemperature: datasets.surfaceTemperature
      .data as SurfaceTemperatureData | null,
    vegetation: datasets.vegetation.data as VegetationData | null,
    greenSpace: datasets.greenSpace.data as GreenSpaceData | null,
    hospitalRate: datasets.hospitalRate.data as HospitalRateData | null,
    streetTrees: datasets.streetTrees.data as StreetTreeGrid | null,
  };
  const activeColor =
    colorLayer !== "none" && selectedDatasets[colorLayer] ? colorLayer : "none";

  if (!comunas) return null;

  return (
    <GeoJSON
      key={JSON.stringify([selectedDatasets, activeColor])}
      data={comunas}
      style={(feature) =>
        getComunaStyle(feature as GeoJSON.Feature, mapData, activeColor)
      }
      onEachFeature={(feature, layer) => {
        const comuna: unknown = feature.properties?.comuna;
        if (typeof comuna === "number" || typeof comuna === "string") {
          layer.bindTooltip(
            createComunaTooltip(comuna, mapData, selectedDatasets),
          );
        }
      }}
    />
  );
}
