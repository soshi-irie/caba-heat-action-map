/** Latitude/longitude coordinate pair [lat, lng] */
export type Coordinate = [number, number];

/** Map of comuna ID to elderly population percentage */
export type PopulationData = Record<string, number>;

export type LandsatMeasurement = {
  mean: number | null;
  coverage: number;
  mean_observations: number;
};

type LandsatDataset<K extends "surface_temperature_c" | "ndvi"> = {
  period: { start: string; end: string };
  scenes: { id: string; datetime: string; scene_cloud_cover: number }[];
  comunas: Record<string, Record<K, LandsatMeasurement>>;
};

export type SurfaceTemperatureData = LandsatDataset<"surface_temperature_c">;
export type VegetationData = LandsatDataset<"ndvi">;

export type GreenSpaceData = {
  comuna: number;
  year: number;
  green_space_hectares_per_1000_inhabitants: number;
}[];

export type StreetTreeGrid = GeoJSON.FeatureCollection<
  GeoJSON.Polygon,
  { tree_count: number | null }
> & {
  grid_size_meters: number;
  survey_period: string;
};

export type HospitalData = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  {
    id: number;
    nombre: string;
    tipo: string;
    dirreccion: string;
    comuna: number;
  }
>;

export type HospitalRateData = Record<
  string,
  { count: number; population: number; per100000: number }
>;

/** Aggregated map data containing all datasets */
export type MapData = {
  elderlyPercentage: PopulationData | null;
  surfaceTemperature: SurfaceTemperatureData | null;
  vegetation: VegetationData | null;
  greenSpace: GreenSpaceData | null;
  hospitalRate: HospitalRateData | null;
  streetTrees: StreetTreeGrid | null;
};

/** Display flags controlling which data layers are shown on the map */
export type SelectedDatasets = {
  elderlyPercentage: boolean;
  surfaceTemperature: boolean;
  vegetation: boolean;
  greenSpace: boolean;
  streetTrees: boolean;
  hospitals: boolean;
  hospitalRate: boolean;
};

export type ComunaDataset = Exclude<
  keyof SelectedDatasets,
  "streetTrees" | "hospitals"
>;
export type MapColorLayer = ComunaDataset | "none";

/** Dataset names and URLs for map data loading */
export type MapDatasetConfig = {
  communas: string;
  elderly: string;
};

/**
 * Formatter for a single dataset type in tooltips.
 * Receives the dataset and comuna ID, returns formatted string.
 */
export type DatasetFormatter = {
  key: ComunaDataset;
  format: (data: unknown, id: string) => string;
};
