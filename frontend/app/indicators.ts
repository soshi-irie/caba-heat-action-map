/**
 * The indicator registry: everything the app knows about each layer in one
 * place (labels, scale, tooltip, legend text, per-radio variant). The sidebar,
 * map styling, tooltips and legends all read from here.
 *
 * Keep runtime imports out of this file (type imports only): the tests load it
 * directly with Node.
 */
import type { Language } from "./language";
import type {
  ComunaDataset,
  ElderlyRadioEntry,
  LandsatRadioEntry,
  RadioAccessEntry,
  StreetTreeDensity,
  MapData,
  SelectedDatasets,
} from "./types/map";

export type L10n = { es: string; en: string };

/** Linear color scale: `min` maps to the lowest opacity, `max` and above to the highest. */
export type Scale = {
  color: string;
  min: number;
  max: number;
  /** Fill opacity at `min` and at `max`; defaults to [0, 1]. */
  opacity?: [number, number];
};

export type GroupId = "environment" | "demography" | "facilities";

export const groups: { id: GroupId; label: L10n }[] = [
  { id: "environment", label: { es: "Ambiente", en: "Environment" } },
  { id: "demography", label: { es: "Demografía", en: "Demography" } },
  { id: "facilities", label: { es: "Establecimientos", en: "Facilities" } },
];

export type Dimension = "exposure" | "sensitivity" | "capacity";

export const dimensions: { id: Dimension; label: L10n }[] = [
  { id: "exposure", label: { es: "Exposición", en: "Exposure" } },
  { id: "sensitivity", label: { es: "Sensibilidad", en: "Sensitivity" } },
  { id: "capacity", label: { es: "Capacidad de adaptación", en: "Adaptive capacity" } },
];

export type Direction = "higher-worse" | "higher-better";

/** How an indicator enters a region profile. Indicators without it are not profiled. */
export type ProfileSpec = { dimension: Dimension; direction: Direction };

/** A piece of a citation: plain text, a link, or the data year (when known). */
export type CitationPart = L10n | { href: string; label: L10n } | { year: true };

export type LicenseStatus = "confirmed" | "assumed" | "unverified" | "unspecified";

export type Source = {
  /** Short name for profile rows. */
  name: L10n;
  /** The attribution paragraph shown under the sidebar. */
  citation: CitationPart[];
  /** Reference period when it is fixed; omitted when it comes from the data or is unknown. */
  period?: L10n;
  license: { status: LicenseStatus; name?: string; href?: string };
  /** One short line about what the numbers do and do not mean. */
  caveat?: L10n;
  /** Only cited while this layer is selected, or while a per-radio layer is shown. */
  showWhen?: keyof SelectedDatasets | "radio";
};

/** "30.988 de 221.001 personas" (es) or "30,988 of 221,001 people" (en). */
export function formatCount(part: number, whole: number, language: Language): string {
  return language === "es"
    ? `${formatNumber(part, language)} de ${formatNumber(whole, language)} personas`
    : `${formatNumber(part, language)} of ${formatNumber(whole, language)} people`;
}

export function scaleOpacity(scale: Scale, value: number): number {
  const [low, high] = scale.opacity ?? [0, 1];
  const t = Math.min(Math.max((value - scale.min) / (scale.max - scale.min), 0), 1);
  return low + (high - low) * t;
}

const localeOf = (language: Language) => (language === "es" ? "es-AR" : "en-US");
export function formatNumber(value: number, language: Language, digits?: number) {
  return value.toLocaleString(
    localeOf(language),
    digits === undefined
      ? undefined
      : { minimumFractionDigits: digits, maximumFractionDigits: digits },
  );
}

type LegendSpec = {
  /** Heading above the scale; `year` is the data year of the dataset, if known. */
  title?: (language: Language, year?: number | null) => string;
  note: L10n;
  /** Also label the midpoint of the scale. */
  midLabel?: boolean;
  noData?: L10n;
  /** Tailwind opacity class of the "no data" swatch. */
  noDataOpacityClass?: string;
};

/** Per-census-radio variant of a comuna indicator. */
export type RadioSpec = {
  /** Key, in the loaded datasets, of the per-radio values. */
  datasetKey:
    | "elderlyRadios"
    | "surfaceTemperatureRadios"
    | "vegetationRadios"
    | "unmetAccessRadios"
    | "streetTreesRadios";
  url: string;
  /** Replaces the comuna scale when the radio values need a different range. */
  scale?: Scale;
  /** Legend note shown instead of the comuna one. */
  note: L10n;
  /** Sources of the per-radio values (they differ from the comuna ones). */
  sources: SourceId[];
  value(entry: unknown): number | null;
  /** Tooltip lines describing one radio. */
  describe(entry: unknown, language: Language): string[];
};

export type ColorIndicator = {
  kind: "fill";
  group: GroupId;
  /** Sidebar checkbox label. */
  label: L10n;
  /** Label in the map-coloring list, when it differs from `label`. */
  colorLabel?: L10n;
  /** Suffix for numbers, such as "%" or " °C". */
  unit: string;
  /** Decimals shown when the value is quoted next to a radio's. */
  digits: number;
  scale: Scale;
  legend: LegendSpec;
  comunaValue(mapData: MapData, id: string): number | null;
  tooltip(mapData: MapData, id: string, language: Language): string;
  radio?: RadioSpec;
  sources: SourceId[];
  profile?: ProfileSpec;
};

export type GridIndicator = {
  kind: "grid";
  group: GroupId;
  label: L10n;
  sources: SourceId[];
  profile?: ProfileSpec;
  scale: Scale;
  legend: LegendSpec;
  tooltip(count: number | null, language: Language): string;
};

export type PointIndicator = {
  kind: "points";
  group: GroupId;
  label: L10n;
  sources: SourceId[];
  profile?: ProfileSpec;
};

export type Indicator = ColorIndicator | GridIndicator | PointIndicator;

const text = (es: string, en: string): L10n => ({ es, en });

const link = (href: string, es: string, en: string = es) => ({
  href,
  label: { es, en },
});
const ccBy25 = link("https://creativecommons.org/licenses/by/2.5/ar/", "CC BY 2.5 Argentina");
const ccBy25License = {
  status: "confirmed",
  name: "CC BY 2.5 Argentina",
  href: "https://creativecommons.org/licenses/by/2.5/ar/",
} as const;

/** Every dataset the app draws on. Key order is the order of the sidebar citations. */
export const sources = {
  comunas: {
    name: text("Límites de comunas, GCBA", "Comuna boundaries, GCBA"),
    citation: [
      text("Datos de límites de comunas: ", "Comuna boundary data: "),
      link("https://data.buenosaires.gob.ar/dataset/comunas", "Comunas"),
      text(", Gobierno de la Ciudad de Buenos Aires, ", ", Buenos Aires City Government, "),
      ccBy25,
      text(".", "."),
    ],
    license: ccBy25License,
  },
  landsat: {
    name: text("Landsat 8–9 (USGS/NASA)", "Landsat 8–9 (USGS/NASA)"),
    citation: [
      text(
        "Landsat 8–9 Colección 2 Nivel 2, USGS/NASA. Verano 2022–23 con filtrado de nubes; observaciones satelitales diurnas, no temperatura del aire. ",
        "Landsat 8–9 Collection 2 Level 2, USGS/NASA. Cloud-filtered summer 2022–23 daytime satellite observations, not air temperature. ",
      ),
      link(
        "https://www.usgs.gov/landsat-missions/landsat-collection-2-level-2-science-products",
        "Información del producto",
        "Product information",
      ),
      text(
        ". La cobertura es la proporción de píxeles de la comuna con observaciones válidas.",
        ". Coverage is the share of comuna pixels with valid observations.",
      ),
    ],
    period: text("verano 2022–23", "summer 2022–23"),
    license: { status: "confirmed", name: "Public domain (USGS)" },
    caveat: text(
      "Temperatura de la superficie diurna, no del aire.",
      "Daytime surface temperature, not air temperature.",
    ),
  },
  greenSpace: {
    name: text("Espacios verdes por comuna, GCBA", "Green space by comuna, GCBA"),
    citation: [
      text("Datos de espacios verdes: ", "Green space data: "),
      link(
        "https://data.buenosaires.gob.ar/dataset/disposicion-urbana/resource/2a76b6aa-3811-4fc7-8e1c-67e4dc314b64",
        "Superficie de espacios verdes por habitante por comuna",
        "Green space per inhabitant by comuna",
      ),
      text(", Gobierno de la Ciudad de Buenos Aires", ", Buenos Aires City Government"),
      { year: true },
      text(", ", ", "),
      ccBy25,
      text(".", "."),
    ],
    license: ccBy25License,
    caveat: text("Publicado solo por comuna.", "Published by comuna only."),
  },
  streetTrees: {
    name: text("Arbolado público lineal, GCBA", "Street trees, GCBA"),
    citation: [
      text("Datos de arbolado público: ", "Street-tree data: "),
      link(
        "https://data.buenosaires.gob.ar/dataset/arbolado-publico-lineal/resource/ecf38a47-563f-42c1-9bd4-7cedf35d536b",
        "Arbolado público lineal",
        "Street trees",
      ),
      text(
        ", Gobierno de la Ciudad de Buenos Aires (2017–2018), ",
        ", Buenos Aires City Government (2017–2018), ",
      ),
      ccBy25,
      text(
        ". Se excluyen las planteras vacías y los registros sin coordenadas.",
        ". Empty tree pits and records without coordinates are excluded.",
      ),
    ],
    period: text("2017–2018", "2017–2018"),
    license: ccBy25License,
    caveat: text(
      "Árboles registrados, no cobertura de copa.",
      "Recorded street trees, not canopy cover.",
    ),
  },
  refes: {
    name: text("REFES, establecimientos de salud", "REFES, healthcare facilities"),
    citation: [
      text(
        "Datos de establecimientos de salud: REFES, agosto de 2019. Los marcadores representan ubicaciones aproximadas a partir de direcciones; no se mapearon todos los establecimientos elegibles. ",
        "Healthcare facility data: REFES, August 2019. Markers represent approximate locations based on addresses; not all eligible facilities were mapped. ",
      ),
      link(
        "https://www.openstreetmap.org/copyright",
        "La geocodificación utiliza datos de los colaboradores de OpenStreetMap",
        "Geocoding uses data from OpenStreetMap contributors",
      ),
      text(".", "."),
    ],
    period: text("agosto de 2019", "August 2019"),
    license: { status: "unverified" },
    caveat: text(
      "Ubicaciones aproximadas; no se mapearon todos los establecimientos elegibles.",
      "Approximate locations; not all eligible facilities were mapped.",
    ),
  },
  shelters: {
    name: text("Red de Refugios Climáticos, GCBA", "Climate shelter network, GCBA"),
    citation: [
      text("Datos de refugios climáticos: ", "Climate shelter data: "),
      link(
        "https://buenosaires.gob.ar/gcaba_historico/red-de-refugios-climaticos-de-la-ciudad-de-buenos-aires/red-de-refugios-climaticos-de-la-ciudad",
        "Red de Refugios Climáticos",
      ),
      text(
        ", Gobierno de la Ciudad de Buenos Aires. Licencia no especificada. Los marcadores son ubicaciones aproximadas a partir de direcciones geocodificadas con el ",
        ", Buenos Aires City Government. License unspecified. Markers are approximate locations based on addresses geocoded with the ",
      ),
      link(
        "https://servicios.usig.buenosaires.gob.ar/normalizar",
        "servicio de normalización de direcciones de la Ciudad (USIG)",
        "city address normalization service (USIG)",
      ),
      text(
        "; algunas direcciones no pudieron ubicarse con precisión.",
        "; some addresses could not be located precisely.",
      ),
    ],
    license: { status: "unspecified" },
    caveat: text(
      "Ubicaciones aproximadas a partir de direcciones geocodificadas.",
      "Approximate locations from geocoded addresses.",
    ),
  },
  censusAge65: {
    name: text("INDEC, Censo 2022 (cuadro 7.1)", "INDEC, 2022 Census (table 7.1)"),
    citation: [
      text("Datos de población: INDEC, ", "Population data: INDEC, "),
      link(
        "https://censo.gob.ar/index.php/datos_definitivos_caba/",
        "resultados definitivos del Censo 2022, cuadro 7.1",
        "2022 Census final results, table 7.1",
      ),
      text(
        ". Porcentajes de 2022 extraídos por comuna. ",
        ". 2022 percentages extracted by comuna. ",
      ),
      link("https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0"),
    ],
    period: text("2022", "2022"),
    // DATA_SOURCES.md: assumed from INDEC's site-wide licence, pending confirmation.
    license: {
      status: "assumed",
      name: "CC BY-SA 4.0",
      href: "https://creativecommons.org/licenses/by-sa/4.0/",
    },
    caveat: text(
      "Personas en viviendas particulares.",
      "People in private dwellings.",
    ),
  },
  totalPopulation: {
    name: text("INDEC, Censo 2022 (cuadro 2.1)", "INDEC, 2022 Census (table 2.1)"),
    citation: [
      text("Población total: INDEC, ", "Total population: INDEC, "),
      link(
        "https://censo.gob.ar/wp-content/uploads/2023/11/c2022_caba_est_c2_1.xlsx",
        "resultados definitivos del Censo 2022, cuadro 2.1",
        "2022 Census final results, table 2.1",
      ),
      text(
        ". Licencia no confirmada de forma independiente.",
        ". License not independently confirmed.",
      ),
    ],
    period: text("2022", "2022"),
    license: { status: "unverified" },
    caveat: text(
      "Población de 2022 dividida por establecimientos de 2019.",
      "2022 population divided into 2019 facility records.",
    ),
    showWhen: "hospitalRate",
  },
  censusRadios: {
    name: text("INDEC, Censo 2022 (radios)", "INDEC, 2022 Census (radios)"),
    citation: [
      text(
        "Datos por radio censal: INDEC, Censo Nacional de Población, Hogares y Viviendas 2022 (límites de los radios y población por radio). Licencia no verificada.",
        "Census radio data: INDEC, 2022 National Population, Household and Housing Census (radio boundaries and population by radio). License not verified.",
      ),
    ],
    period: text("2022", "2022"),
    license: { status: "unverified" },
    caveat: text(
      "Personas en viviendas particulares; los porcentajes de radios pequeños son inestables.",
      "People in private dwellings; percentages in small radios are unstable.",
    ),
    showWhen: "radio",
  },
  /** Our own calculation, from the census counts and the facility locations above. */
  access: {
    name: text("Cálculo propio sobre censo y ubicaciones", "Own calculation from census and facility locations"),
    citation: [
      text(
        "Personas de 65 años y más a más de 500 m en línea recta de un refugio climático o de un establecimiento con internación mapeado. Se asume que los residentes se reparten uniformemente dentro de cada radio censal.",
        "People aged 65 and over more than 500 m in a straight line from a climate shelter or a mapped inpatient facility. Residents are assumed to be spread evenly within each census radio.",
      ),
    ],
    license: { status: "unverified" },
    caveat: text(
      "Distancia en línea recta, no a pie; los radios de más de 1 km son aproximados.",
      "Straight-line distance, not walking; radios wider than 1 km are approximate.",
    ),
  },
} satisfies Record<string, Source>;

export type SourceId = keyof typeof sources;
export const sourceIds = Object.keys(sources) as SourceId[];

function defineRadio<Entry>(
  spec: Omit<RadioSpec, "value" | "describe"> & {
    value(entry: Entry): number | null;
    describe(entry: Entry, language: Language): string[];
  },
): RadioSpec {
  return spec as unknown as RadioSpec;
}


const ELDERLY_MAX = 30;
const TEMPERATURE_COMUNA_SCALE: Scale = { color: "#e65100", min: 35, max: 40 };
// Per-radio values spread wider than comuna means, so the scale does too.
const TEMPERATURE_RADIO_SCALE: Scale = { color: "#e65100", min: 33, max: 42 };
const NDVI_SCALE: Scale = { color: "#16803d", min: 0.1, max: 0.4 };

const fittedToComunas = text(
  "La escala se ajusta al rango observado entre comunas para resaltar las diferencias; no es una escala absoluta. Los valores fuera de ella se limitan para su visualización.",
  "The scale is fitted to the range observed across comunas to highlight differences; it is not an absolute scale. Values outside it are capped for display.",
);
const fittedToRadios = text(
  "Cada forma es un radio censal. La escala se ajusta al rango observado entre radios; los valores fuera de ella se limitan para su visualización.",
  "Each shape is a census radio. The scale is fitted to the range observed across radios; values outside it are capped for display.",
);
const groundNotAir = text(
  " La temperatura de la superficie mide el suelo, no el aire.",
  " Surface temperature measures the ground, not the air.",
);
const thermalResolution = text(
  " La resolución térmica de Landsat (~100 m) es mayor que la de la mayoría de los radios: cada valor refleja el entorno de ~100 m, no solo el radio.",
  " Landsat's thermal resolution (~100 m) is coarser than most radios: each value reflects the surrounding ~100 m, not only the radio.",
);
const join = (...parts: L10n[]): L10n =>
  text(parts.map((p) => p.es).join(""), parts.map((p) => p.en).join(""));

function describeLandsat(
  entry: LandsatRadioEntry,
  language: Language,
  label: L10n,
  digits: number,
  unit: string,
): string[] {
  if (entry.mean == null) {
    const name = label[language].charAt(0).toUpperCase() + label[language].slice(1);
    return [language === "es" ? `${name}: sin datos` : `${name}: no data`];
  }
  const value = `${formatNumber(entry.mean, language, digits)}${unit}`;
  const coverage = Math.round(entry.coverage * 100);
  const observations = formatNumber(entry.mean_observations ?? 0, language, 1);
  return [
    language === "es"
      ? `Radio censal, ${label.es}: ${value} (${coverage}% de cobertura; ${observations} observaciones por píxel)`
      : `Census radio, ${label.en}: ${value} (${coverage}% coverage; ${observations} observations per pixel)`,
  ];
}

export const indicators = {
  elderlyPercentage: {
    kind: "fill",
    group: "demography",
    label: text(
      "Población de 65 años y más (2022)",
      "Population aged 65 and over (2022)",
    ),
    colorLabel: text("Población de 65 años y más", "Population aged 65 and over"),
    unit: "%",
    digits: 1,
    scale: { color: "#ff0000", min: 0, max: ELDERLY_MAX },
    legend: {
      midLabel: true,
      note: text(
        `Porcentaje de la población en viviendas particulares, censo 2022. Los valores iguales o superiores al ${ELDERLY_MAX}% se muestran en rojo intenso.`,
        `Percentage of the population in private dwellings, 2022 census. Values at or above ${ELDERLY_MAX}% are shown in deep red.`,
      ),
    },
    comunaValue: (mapData: MapData, id: string) =>
      mapData.elderlyPercentage?.[id] ?? null,
    tooltip(mapData: MapData, id: string, language: Language) {
      const percentage = mapData.elderlyPercentage?.[id];
      if (percentage === undefined) {
        return language === "es" ? "65 años y más: sin datos" : "Aged 65 and over: no data";
      }
      const counts = mapData.elderlyCounts?.[id];
      const share = formatNumber(counts?.percentage ?? percentage, language, 1);
      return language === "es"
        ? `${share}% de 65 años y más${counts ? ` (${formatCount(counts.elderly, counts.total, language)})` : ""}`
        : `${share}% aged 65 and over${counts ? ` (${formatCount(counts.elderly, counts.total, language)})` : ""}`;
    },
    sources: ["censusAge65"],
    profile: { dimension: "sensitivity", direction: "higher-worse" },
    radio: defineRadio<ElderlyRadioEntry>({
      datasetKey: "elderlyRadios",
      url: "/elderly-population-radios.json",
      sources: ["censusRadios"],
      note: text(
        `Porcentaje de la población en viviendas particulares, censo 2022. Los valores iguales o superiores al ${ELDERLY_MAX}% se muestran en rojo intenso. Cada forma es un radio censal (unas pocas manzanas); los radios con menos de 50 residentes dan porcentajes poco fiables.`,
        `Percentage of the population in private dwellings, 2022 census. Values at or above ${ELDERLY_MAX}% are shown in deep red. Each shape is a census radio (a few blocks); radios with fewer than 50 residents give unreliable percentages.`,
      ),
      value: (entry) => entry.percentage,
      describe(entry, language) {
        const percentage = formatNumber(entry.percentage, language, 1);
        const counts = `${formatNumber(entry.elderly, language)} / ${formatNumber(entry.total, language)}`;
        const lines = [
          language === "es"
            ? `Radio censal: ${percentage}% de 65 años y más (${counts} residentes)`
            : `Census radio: ${percentage}% aged 65 and over (${counts} residents)`,
        ];
        if (entry.small_population) {
          lines.push(
            language === "es"
              ? "Menos de 50 residentes: el porcentaje es poco fiable."
              : "Fewer than 50 residents: the percentage is unreliable.",
          );
        }
        return lines;
      },
    }),
  },
  surfaceTemperature: {
    kind: "fill",
    group: "environment",
    label: text("Temperatura de la superficie", "Surface temperature"),
    unit: " °C",
    digits: 1,
    scale: TEMPERATURE_COMUNA_SCALE,
    legend: { note: join(fittedToComunas, groundNotAir) },
    comunaValue: (mapData: MapData, id: string) =>
      mapData.surfaceTemperature?.comunas[id]?.surface_temperature_c?.mean ?? null,
    tooltip(mapData: MapData, id: string, language: Language) {
      const measurement = mapData.surfaceTemperature?.comunas[id]?.surface_temperature_c;
      if (measurement?.mean == null) {
        return language === "es"
          ? "Temperatura de la superficie: sin datos"
          : "Surface temperature: no data";
      }
      const value = formatNumber(measurement.mean, language, 1);
      const coverage = Math.round(measurement.coverage * 100);
      return language === "es"
        ? `Temperatura de la superficie: ${value} °C (${coverage}% de cobertura)`
        : `Surface temperature: ${value} °C (${coverage}% coverage)`;
    },
    sources: ["landsat"],
    profile: { dimension: "exposure", direction: "higher-worse" },
    radio: defineRadio<LandsatRadioEntry>({
      datasetKey: "surfaceTemperatureRadios",
      url: "/surface-temperature-radios.json",
      sources: ["landsat", "censusRadios"],
      scale: TEMPERATURE_RADIO_SCALE,
      note: join(fittedToRadios, groundNotAir, thermalResolution),
      value: (entry) => entry.mean,
      describe: (entry, language) =>
        describeLandsat(
          entry,
          language,
          text("temperatura de la superficie", "surface temperature"),
          1,
          " °C",
        ),
    }),
  },
  vegetation: {
    kind: "fill",
    group: "environment",
    label: text("Vegetación (NDVI)", "Vegetation (NDVI)"),
    unit: "",
    digits: 2,
    scale: NDVI_SCALE,
    legend: { note: fittedToComunas },
    comunaValue: (mapData: MapData, id: string) =>
      mapData.vegetation?.comunas[id]?.ndvi?.mean ?? null,
    tooltip(mapData: MapData, id: string, language: Language) {
      const measurement = mapData.vegetation?.comunas[id]?.ndvi;
      if (measurement?.mean == null) {
        return language === "es" ? "NDVI: sin datos" : "NDVI: no data";
      }
      const value = formatNumber(measurement.mean, language, 2);
      const coverage = Math.round(measurement.coverage * 100);
      return language === "es"
        ? `NDVI: ${value} (${coverage}% de cobertura)`
        : `NDVI: ${value} (${coverage}% coverage)`;
    },
    sources: ["landsat"],
    profile: { dimension: "capacity", direction: "higher-better" },
    radio: defineRadio<LandsatRadioEntry>({
      datasetKey: "vegetationRadios",
      url: "/vegetation-radios.json",
      sources: ["landsat", "censusRadios"],
      note: fittedToRadios,
      value: (entry) => entry.mean,
      describe: (entry, language) =>
        describeLandsat(entry, language, text("NDVI", "NDVI"), 2, ""),
    }),
  },
  greenSpace: {
    kind: "fill",
    group: "environment",
    label: text("Espacios verdes por habitante", "Green space per inhabitant"),
    unit: "",
    digits: 2,
    scale: { color: "#007c83", min: 0, max: 2 },
    sources: ["greenSpace"],
    profile: { dimension: "capacity", direction: "higher-better" },
    legend: {
      title: (language, year) =>
        `${language === "es" ? "Espacios verdes" : "Green space"}${year != null ? ` (${year})` : ""}`,
      note: text(
        "Hectáreas por cada 1.000 habitantes. Los valores iguales o superiores a 2 se muestran con el color más intenso.",
        "Hectares per 1,000 residents. Values at or above 2 are shown in the darkest color.",
      ),
    },
    comunaValue: (mapData: MapData, id: string) =>
      mapData.greenSpace?.find((record) => String(record.comuna) === id)
        ?.green_space_hectares_per_1000_inhabitants ?? null,
    tooltip(mapData: MapData, id: string, language: Language) {
      const record = mapData.greenSpace?.find((entry) => String(entry.comuna) === id);
      return record
        ? language === "es"
          ? `Espacios verdes: ${record.green_space_hectares_per_1000_inhabitants.toLocaleString("es-AR", { maximumFractionDigits: 20 })} ha por cada 1.000 habitantes (${record.year})`
          : `Green space: ${record.green_space_hectares_per_1000_inhabitants.toLocaleString("en-US", { maximumFractionDigits: 20 })} ha per 1,000 residents (${record.year})`
        : language === "es"
          ? "Espacios verdes: sin datos"
          : "Green space: no data";
    },
  },
  streetTrees: {
    kind: "fill",
    group: "environment",
    label: text("Arbolado público (2017–2018)", "Street trees (2017–2018)"),
    unit: "",
    digits: 1,
    scale: { color: "#6d28d9", min: 0, max: 50 },
    sources: ["streetTrees"],
    legend: {
      title: (language) =>
        language === "es"
          ? "Árboles por hectárea (arbolado público, 2017–2018)"
          : "Trees per hectare (street trees, 2017–2018)",
      note: text(
        "Árboles del arbolado público registrados por hectárea. Cada forma es un radio censal; las comunas son el total de sus radios. Los radios sin árboles registrados se muestran con cero. No es densidad de árboles ni cobertura de copa. Los radios pequeños pueden variar mucho.",
        "Recorded street trees per hectare. Each shape is a census radio; comunas are the total of their radios. Radios with no recorded trees show zero. This is not tree density or canopy cover. Small radios can vary a lot.",
      ),
    },
    comunaValue: (mapData: MapData, id: string) => mapData.streetTrees?.[id]?.per_ha ?? null,
    tooltip(mapData: MapData, id: string, language: Language) {
      const entry = mapData.streetTrees?.[id];
      if (!entry) return language === "es" ? "Sin datos" : "No data";
      return language === "es"
        ? `${formatNumber(entry.per_ha, language, 1)} árboles por hectárea (${formatNumber(entry.trees, language, 0)} árboles)`
        : `${formatNumber(entry.per_ha, language, 1)} trees per hectare (${formatNumber(entry.trees, language, 0)} trees)`;
    },
    radio: defineRadio<StreetTreeDensity>({
      datasetKey: "streetTreesRadios",
      url: "/street-trees-radios.json",
      sources: ["streetTrees", "censusRadios"],
      note: text(
        "Árboles del arbolado público registrados por hectárea en cada radio censal. Los radios sin árboles registrados se muestran con cero, y los radios pequeños pueden variar mucho. Los valores iguales o superiores a 50 se muestran con el color más intenso. No es densidad de árboles ni cobertura de copa.",
        "Recorded street trees per hectare in each census radio. Radios with no recorded trees show zero, and small radios can vary a lot. Values at or above 50 are shown in the darkest color. This is not tree density or canopy cover.",
      ),
      value: (entry) => entry.per_ha,
      describe(entry, language) {
        const density = formatNumber(entry.per_ha, language, 1);
        const trees = formatNumber(entry.trees, language, 0);
        const hectares = formatNumber(entry.hectares, language, 1);
        return [
          language === "es"
            ? `Radio censal: ${density} árboles por hectárea (${trees} árboles en ${hectares} ha)`
            : `Census radio: ${density} trees per hectare (${trees} trees in ${hectares} ha)`,
        ];
      },
    }),
  },
  hospitals: {
    kind: "points",
    group: "facilities",
    label: text("Establecimientos de salud", "Healthcare facilities"),
    sources: ["refes"],
    profile: { dimension: "capacity", direction: "higher-better" },
  },
  coolSpaces: {
    kind: "points",
    group: "facilities",
    label: text("Refugios climáticos", "Climate shelters"),
    sources: ["shelters"],
    profile: { dimension: "capacity", direction: "higher-better" },
  },
  hospitalRate: {
    kind: "fill",
    group: "facilities",
    label: text(
      "Establecimientos con internación por cada 100.000 habitantes",
      "Inpatient facilities per 100,000 residents",
    ),
    unit: "",
    digits: 2,
    scale: { color: "#b45309", min: 0, max: 13 },
    sources: ["refes", "totalPopulation"],
    profile: { dimension: "capacity", direction: "higher-better" },
    legend: {
      title: (language) =>
        language === "es"
          ? "Establecimientos con internación mapeados por cada 100.000 habitantes"
          : "Mapped inpatient facilities per 100,000 residents",
      note: text(
        "Registros geocodificados de establecimientos con internación del REFES de 2019 divididos por la población del censo 2022. No se pudieron mapear 11 registros elegibles; la geocodificación y la asignación de comunas pueden ser imprecisas. Cero indica que no hay registros mapeados, no que no existan establecimientos. No es una medida de acceso a la salud ni de capacidad.",
        "Geocoded 2019 REFES inpatient facility records divided by the 2022 census population. Eleven eligible records could not be mapped; geocoding and comuna assignments may be inaccurate. Zero means no mapped records, not that no facilities exist. This does not measure healthcare access or capacity.",
      ),
    },
    comunaValue: (mapData: MapData, id: string) =>
      mapData.hospitalRate?.[id]?.per100000 ?? null,
    tooltip(mapData: MapData, id: string, language: Language) {
      const rate = mapData.hospitalRate?.[id];
      return rate
        ? language === "es"
          ? `Establecimientos con internación mapeados: ${rate.per100000.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por cada 100.000 habitantes (${rate.count.toLocaleString("es-AR")} establecimientos; población de 2022: ${rate.population.toLocaleString("es-AR")})`
          : `Mapped inpatient facilities: ${rate.per100000.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} per 100,000 residents (${rate.count.toLocaleString("en-US")} facilities; 2022 population: ${rate.population.toLocaleString("en-US")})`
        : language === "es"
          ? "Establecimientos con internación mapeados: sin datos"
          : "Mapped inpatient facilities: no data";
    },
  },
  unmetAccess: {
    kind: "fill",
    group: "facilities",
    label: text(
      "Personas de 65 años y más sin cobertura a 500 m",
      "People aged 65+ without cover within 500 m",
    ),
    unit: " personas",
    digits: 0,
    // Largest comuna in the data is about 15,800; the scale stops just above it.
    scale: { color: "#9d174d", min: 0, max: 16000 },
    sources: ["access", "shelters", "refes"],
    legend: {
      title: (language) =>
        language === "es"
          ? "Personas de 65 años y más a más de 500 m de un refugio o establecimiento"
          : "People aged 65+ more than 500 m from a shelter or facility",
      note: text(
        "Personas de 65 años y más que viven a más de 500 m en línea recta de un refugio climático o de un establecimiento con internación mapeado. Se pasa el cursor para ver la cifra y su porcentaje sobre los mayores de 65 de la comuna. Cálculo propio: los residentes se reparten uniformemente dentro de cada radio.",
        "People aged 65 and over living more than 500 m in a straight line from a climate shelter or a mapped inpatient facility. Hover for the figure and its share of the comuna's 65+. Own calculation: residents are assumed evenly spread within each radio.",
      ),
    },
    comunaValue: (mapData: MapData, id: string) => mapData.unmetAccess?.[id]?.unmet ?? null,
    tooltip(mapData: MapData, id: string, language: Language) {
      const entry = mapData.unmetAccess?.[id];
      if (!entry) return language === "es" ? "Sin cobertura a 500 m: sin datos" : "Beyond 500 m: no data";
      const share = formatNumber(entry.unmet_share, language, 1);
      return language === "es"
        ? `${formatNumber(entry.unmet, language, 0)} personas sin cobertura a 500 m (${share}% de los 65+)`
        : `${formatNumber(entry.unmet, language, 0)} people beyond 500 m (${share}% of those 65+)`;
    },
    radio: defineRadio<RadioAccessEntry>({
      datasetKey: "unmetAccessRadios",
      url: "/access-radios.json",
      sources: ["access", "shelters", "refes", "censusRadios"],
      note: text(
        "Personas de 65 años y más que viven a más de 500 m en línea recta de un refugio climático o de un establecimiento con internación mapeado, por radio censal. Los valores iguales o superiores a 200 se muestran con el color más intenso. Los radios de más de 1 km son aproximados.",
        "People aged 65 and over living more than 500 m in a straight line from a climate shelter or a mapped inpatient facility, per census radio. Values at or above 200 are shown in the darkest color. Radios wider than 1 km are approximate.",
      ),
      scale: { color: "#9d174d", min: 0, max: 200 },
      value: (entry) => entry.unmet,
      describe(entry, language) {
        const count = formatNumber(entry.unmet, language, 0);
        const elderly = formatNumber(entry.elderly, language, 0);
        const lines = [
          language === "es"
            ? `Radio censal: ${count} personas sin cobertura a 500 m (de ${elderly} de 65 años y más)`
            : `Census radio: ${count} people beyond 500 m (of ${elderly} aged 65 and over)`,
        ];
        if (entry.wide) {
          lines.push(
            language === "es"
              ? "Radio de más de 1 km: estimación aproximada."
              : "Radio wider than 1 km: approximate estimate.",
          );
        }
        return lines;
      },
    }),
  },
} satisfies Record<keyof SelectedDatasets, Indicator>;

export type IndicatorId = keyof typeof indicators;

/** Layers that shade the comunas; also the options of the map-coloring list. */
export const colorIndicatorIds = (Object.keys(indicators) as IndicatorId[]).filter(
  (id): id is ComunaDataset => indicators[id].kind === "fill",
);

/** Color layers that can also be drawn per census radio. */
export type RadioLayer = {
  [K in IndicatorId]: (typeof indicators)[K] extends { radio: unknown } ? K : never;
}[IndicatorId];

export function isRadioLayer(name: string): name is RadioLayer {
  return name in indicators && "radio" in indicators[name as IndicatorId];
}

export function getRadioSpec(layer: RadioLayer): RadioSpec {
  return indicators[layer].radio;
}

/** Scale used to shade a color layer, per radio or per comuna. */
export function getScale(layer: ComunaDataset, perRadio: boolean): Scale {
  const indicator: ColorIndicator = indicators[layer];
  return (perRadio && indicator.radio?.scale) || indicator.scale;
}

/** Plain-language licence line for a source. */
export function licenseText(source: Source, language: Language): string {
  const name = source.license.name ?? "";
  const es = language === "es";
  switch (source.license.status) {
    case "confirmed":
      return es ? `Licencia: ${name}` : `License: ${name}`;
    case "assumed":
      return es ? `Licencia: ${name}, no confirmada` : `License: ${name}, not confirmed`;
    case "unverified":
      return es ? "Licencia no verificada" : "License not verified";
    case "unspecified":
      return es ? "Licencia no especificada" : "License not specified";
  }
}

export function getSource(id: SourceId): Source {
  return sources[id];
}

export function getIndicator(id: IndicatorId): Indicator {
  return indicators[id];
}
