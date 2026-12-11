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

/** Street trees per hectare over a census radio or comuna; `trees` are recorded trees */
export type StreetTreeDensity = {
  trees: number;
  hectares: number;
  per_ha: number;
};

/** Per census radio; null when the radio has no area */
export type StreetTreeRadioData = Record<string, StreetTreeDensity | null>;

/** Per comuna, summed over its radios */
export type StreetTreeComunaData = Record<string, StreetTreeDensity>;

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

export type CoolSpaceData = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  {
    id: number;
    nombre: string;
    direccion: string;
    barrio: string;
    comuna: number;
    /** Geocoding confidence: "alta" | "media" | "revisar" | "estimado" */
    confianza: string;
    /** Caveat about the address or coordinate, empty when there is none */
    nota: string;
  }
>;

export type HospitalRateData = Record<
  string,
  { count: number; population: number; per100000: number }
>;

/** Census radio polygons; `population` counts people in private dwellings */
export type RadioBoundaries = GeoJSON.FeatureCollection<
  GeoJSON.Polygon,
  { id: string; comuna: number; population: number }
>;

export type ElderlyRadioEntry = {
  elderly: number;
  total: number;
  percentage: number;
  small_population?: true;
};

/** 65+ counts and share per census radio, keyed by radio id */
export type ElderlyRadioData = Record<string, ElderlyRadioEntry>;

/** Unmet need per census radio: people 65+ beyond 500 m of a shelter or facility */
export type RadioAccessEntry = {
  elderly: number;
  unmet: number;
  /** Radio is wider than 1 km, so the straight-line estimate is approximate */
  wide: boolean;
};

export type LandsatRadioEntry = {
  mean: number | null;
  coverage: number;
  mean_observations: number | null;
  /** 30 m grid cells whose centre is inside the radio, water included */
  cells: number;
};

/** Surface temperature (°C) or NDVI per census radio, keyed by radio id */
export type LandsatRadioData = Record<string, LandsatRadioEntry>;

/** Geometry used to shade layers that exist per census radio */
export type DetailLevel = "comuna" | "radio";

/** 65+ counts and share per comuna, keyed by comuna number as text */
export type ElderlyComunaCounts = Record<
  string,
  { elderly: number; total: number; percentage: number }
>;

/** Unmet need by comuna, from data/analysis/access.py */
export type AccessComunaData = Record<string, { elderly: number; unmet: number; unmet_share: number }>;

/** Aggregated map data containing all datasets */
export type MapData = {
  elderlyPercentage: PopulationData | null;
  /** 65+ counts and shares by comuna, as recorded in the census. */
  elderlyCounts: ElderlyComunaCounts | null;
  unmetAccess: AccessComunaData | null;
  surfaceTemperature: SurfaceTemperatureData | null;
  vegetation: VegetationData | null;
  greenSpace: GreenSpaceData | null;
  hospitalRate: HospitalRateData | null;
  streetTrees: StreetTreeComunaData | null;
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
  coolSpaces: boolean;
  /** People aged 65+ more than 500 m from a shelter or mapped inpatient facility, by comuna. */
  unmetAccess: boolean;
};

export type ComunaDataset = Exclude<
  keyof SelectedDatasets,
  "hospitals" | "coolSpaces"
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
  format: (data: unknown, id: string, language?: import("../language").Language) => string;
};
