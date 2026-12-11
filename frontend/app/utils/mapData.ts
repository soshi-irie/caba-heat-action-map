import type { DatasetsResult } from "../hooks/useMapDatasets";
import type {
  AccessComunaData,
  ElderlyComunaCounts,
  GreenSpaceData,
  HospitalRateData,
  MapData,
  PopulationData,
  StreetTreeComunaData,
  SurfaceTemperatureData,
  VegetationData,
} from "../types/map";

export function buildMapData(datasets: DatasetsResult): MapData {
  return {
    elderlyPercentage: datasets.elderly.data as PopulationData | null,
    elderlyCounts: datasets.elderlyCounts.data as ElderlyComunaCounts | null,
    unmetAccess: datasets.unmetAccess.data as AccessComunaData | null,
    surfaceTemperature: datasets.surfaceTemperature
      .data as SurfaceTemperatureData | null,
    vegetation: datasets.vegetation.data as VegetationData | null,
    greenSpace: datasets.greenSpace.data as GreenSpaceData | null,
    hospitalRate: datasets.hospitalRate.data as HospitalRateData | null,
    streetTrees: datasets.streetTrees.data as StreetTreeComunaData | null,
  };
}
