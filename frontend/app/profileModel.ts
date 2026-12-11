/**
 * Assembles a region profile from plain values: one row per profiled indicator,
 * grouped by dimension, with its place among regions, its comparison value and
 * the sources it rests on. No file access or React here, so the tests can run
 * it on the real data files.
 *
 * Runtime imports keep their `.ts` extensions so Node can run the tests.
 */
import {
  dimensions,
  formatCount,
  formatNumber,
  getIndicator,
  getRadioSpec,
  getSource,
  indicators,
  isRadioLayer,
  licenseText,
  type Dimension,
  type Direction,
  type IndicatorId,
  type SourceId,
} from "./indicators.ts";
import { areaCentroid, nearestMeters, type AreaGeometry, type LngLat } from "./geo.ts";
import { buildRow, describeStanding, groupByDimension, type Level, type ProfileRow } from "./profile.ts";
import type { Language } from "./language";
import type { MapData } from "./types/map";

/** Values of one indicator for every region at one level, keyed by region id. */
export type Series = Record<string, number | null | undefined>;
/** Census counts behind a share: people aged 65+ and everyone in private dwellings. */
export type Count = { elderly: number; total: number };
export type ProfileSeries = Partial<Record<IndicatorId, Series>>;

/**
 * Radio-level distance rows. They are not map layers, so they live here rather
 * than in the indicator registry (whose keys must match the map layers).
 */
export type DistanceId = "shelterDistance" | "hospitalDistance";

/** People aged 65+ more than 500 m from a shelter or mapped inpatient facility. */
export type AccessId = "unmetElderly";

const DISTANCE_ROWS: Record<
  DistanceId,
  { label: Record<Language, string>; sources: SourceId[]; direction: Direction }
> = {
  shelterDistance: {
    label: {
      es: "Distancia en línea recta al refugio climático más cercano",
      en: "Straight-line distance to the nearest climate shelter",
    },
    sources: ["shelters"],
    direction: "higher-worse",
  },
  hospitalDistance: {
    label: {
      es: "Distancia en línea recta al establecimiento con internación más cercano",
      en: "Straight-line distance to the nearest inpatient facility",
    },
    sources: ["refes"],
    direction: "higher-worse",
  },
};

export type RowView = {
  id: IndicatorId | DistanceId | AccessId;
  label: string;
  /** Formatted value, or null when there is none to show. */
  value: string | null;
  /** Shown instead of the value: not available here, or no data for this region. */
  statusText: string | null;
  percentile: number | null;
  position: string | null;
  standing: string | null;
  /** Comuna value for comparison, shown on radio profiles only. */
  comunaValue: string | null;
  /** The region's figures rest on very few residents. */
  unreliable: boolean;
  /** Estimate that is approximate for this region (a wide radio). */
  approximate: boolean;
  /** Source lines, one per source the value rests on. */
  sources: string[];
};

export type SectionView = {
  dimension: Dimension;
  label: string;
  rows: RowView[];
};

const copy = {
  unavailable: { es: "No disponible a este nivel", en: "Not available at this level" },
  noData: { es: "Sin datos", en: "No data" },
} as const;

/** Profiled indicators, in registry order. */
export function profiledIndicatorIds(): IndicatorId[] {
  return (Object.keys(indicators) as IndicatorId[]).filter(
    (id) => getIndicator(id).profile !== undefined,
  );
}

function formatIndicator(id: IndicatorId, value: number, language: Language): string {
  const indicator = getIndicator(id);
  if (indicator.kind !== "fill") return formatNumber(value, language, 0);
  return `${formatNumber(value, language, indicator.digits)}${indicator.unit}`;
}

/** Metres below one kilometre, kilometres above. */
export function formatDistance(meters: number, language: Language): string {
  if (meters < 1000) return `${formatNumber(Math.round(meters), language)} m`;
  return `${formatNumber(meters / 1000, language, 1)} km`;
}

export function sourceLine(
  id: SourceId,
  language: Language,
  years: Partial<Record<SourceId, string>>,
): string {
  const source = getSource(id);
  const parts = [source.name[language]];
  const period = years[id] ?? source.period?.[language];
  if (period) parts.push(period);
  parts.push(licenseText(source, language));
  if (source.caveat) parts.push(source.caveat[language]);
  return parts.join(" · ");
}

export type BuildProfileInput = {
  level: Level;
  /** The region's id at this level: a comuna number as text, or a radio code. */
  regionId: string;
  /** Its comuna, for radio comparisons. */
  comunaId: number;
  /** Values at this level. An indicator absent from `series` is not available here. */
  series: ProfileSeries;
  /** Comuna values, for radio profiles to compare against. */
  comunaSeries?: ProfileSeries;
  /** 65+ counts for this level's regions, keyed by region id. */
  counts?: Record<string, Count>;
  /** 65+ counts for comunas, for radio comparisons. */
  comunaCounts?: Record<string, Count>;
  /** Straight-line distances in metres, radio profiles only. */
  distanceSeries?: Partial<Record<DistanceId, Series>>;
  /** People aged 65+ beyond 500 m of a facility, by region id at this level. */
  access?: Series;
  /** The region's own radio is wider than 1 km, so its access figure is approximate. */
  accessApproximate?: boolean;
  /** The region itself has very few residents. */
  unreliable?: boolean;
  /** Data years that come from the files rather than the registry. */
  years?: Partial<Record<SourceId, string>>;
  language: Language;
};

type RowSpec = {
  id: IndicatorId | DistanceId | AccessId;
  label: string;
  dimension: Dimension;
  direction: Direction;
  seriesAtLevel: Series | undefined;
  sourceIds: SourceId[];
  format: (value: number) => string;
  comunaValue: number | undefined;
  counts?: Count | null;
  comunaCounts?: Count | null;
  approximate?: boolean;
};

/** Appends the census count to a share, when there is one. */
function withCount(text: string, counts: Count | null | undefined, language: Language): string {
  return counts ? `${text} · ${formatCount(counts.elderly, counts.total, language)}` : text;
}

function rowFor(spec: RowSpec, input: BuildProfileInput): { row: ProfileRow; view: RowView } {
  const { language, regionId, level } = input;
  const years = input.years ?? {};
  const available = spec.seriesAtLevel !== undefined;
  const value = available ? (spec.seriesAtLevel![regionId] ?? null) : null;
  const reference = available ? Object.values(spec.seriesAtLevel!) : [];
  const row = buildRow({
    id: spec.id,
    dimension: spec.dimension,
    direction: spec.direction,
    available,
    value,
    reference,
    unreliable: input.unreliable ?? false,
  });
  const stance = describeStanding(row, level, language);
  const view: RowView = {
    id: spec.id,
    label: spec.label,
    value: value === null ? null : withCount(spec.format(value), spec.counts, language),
    statusText: !available
      ? copy.unavailable[language]
      : value === null
        ? copy.noData[language]
        : null,
    percentile: row.percentile === null ? null : Math.round(row.percentile),
    position: stance?.position ?? null,
    standing: stance?.standing ?? null,
    comunaValue:
      level === "radio" && available && spec.comunaValue != null
        ? withCount(spec.format(spec.comunaValue), spec.comunaCounts, language)
        : null,
    unreliable: row.unreliable && level === "radio",
    approximate: spec.approximate ?? false,
    sources: available
      ? [...new Set(spec.sourceIds)].map((source) => sourceLine(source, language, years))
      : [],
  };
  return { row, view };
}

export function buildProfile(input: BuildProfileInput): SectionView[] {
  const { level, language } = input;
  const indicatorRows = profiledIndicatorIds().map((id) => {
    const indicator = getIndicator(id);
    const profile = indicator.profile!;
    const radio = "radio" in indicator ? indicator.radio : undefined;
    return rowFor(
      {
        id,
        label: indicator.label[language],
        dimension: profile.dimension,
        direction: profile.direction,
        seriesAtLevel: input.series[id],
        sourceIds: level === "comuna" ? indicator.sources : (radio?.sources ?? []),
        format: (value) => formatIndicator(id, value, language),
        comunaValue: input.comunaSeries?.[id]?.[String(input.comunaId)] ?? undefined,
        counts: id === "elderlyPercentage" ? (input.counts?.[input.regionId] ?? null) : undefined,
        comunaCounts:
          id === "elderlyPercentage" && level === "radio"
            ? (input.comunaCounts?.[String(input.comunaId)] ?? null)
            : undefined,
      },
      input,
    );
  });

  // Distance rows exist for radios only: a comuna has no single centre to measure from.
  const distanceRows =
    level === "radio"
      ? (Object.keys(DISTANCE_ROWS) as DistanceId[]).map((id) =>
          rowFor(
            {
              id,
              label: DISTANCE_ROWS[id].label[language],
              dimension: "capacity",
              direction: DISTANCE_ROWS[id].direction,
              seriesAtLevel: input.distanceSeries?.[id],
              sourceIds: DISTANCE_ROWS[id].sources,
              format: (meters) => formatDistance(meters, language),
              comunaValue: undefined,
            },
            input,
          ),
        )
      : [];

  const accessRows =
    input.access !== undefined
      ? [
          rowFor(
            {
              id: "unmetElderly",
              label:
                language === "es"
                  ? "Personas de 65 años y más a más de 500 m de un refugio o establecimiento con internación"
                  : "People aged 65 and over more than 500 m from a shelter or inpatient facility",
              dimension: "capacity",
              direction: "higher-worse",
              seriesAtLevel: input.access,
              sourceIds: ["access", "shelters", "refes"],
              format: (people) => {
                const elderly = input.counts?.[input.regionId]?.elderly;
                const share = elderly ? formatNumber((people / elderly) * 100, language, 1) : null;
                const count = formatNumber(people, language, 0);
                if (share === null) return language === "es" ? `${count} personas` : `${count} people`;
                return language === "es"
                  ? `${count} personas · ${share}% de los 65+`
                  : `${count} people · ${share}% of those 65+`;
              },
              comunaValue: undefined,
              approximate: level === "radio" && input.accessApproximate === true,
            },
            input,
          ),
        ]
      : [];

  const all = [...indicatorRows, ...distanceRows, ...accessRows];
  const viewById = new Map(all.map(({ view }) => [view.id, view]));
  const sections = groupByDimension(
    all.map(({ row }) => row),
    dimensions.map((d) => d.id),
  );
  return sections.map((section) => ({
    dimension: section.dimension,
    label: dimensions.find((d) => d.id === section.dimension)!.label[language],
    rows: section.rows.map((row) => viewById.get(row.id as IndicatorId | DistanceId | AccessId)!),
  }));
}

/**
 * Values of every comuna-level indicator, for comunas 1–15. Points indicators
 * are counts of mapped facilities; the colour indicators come from the registry.
 */
export function buildComunaSeries(
  mapData: MapData,
  hospitals: { properties: { comuna: number } }[],
  shelters: { properties: { comuna: number } }[],
): ProfileSeries {
  const comunas = Array.from({ length: 15 }, (_, i) => String(i + 1));
  const series: ProfileSeries = {};
  for (const id of profiledIndicatorIds()) {
    const indicator = getIndicator(id);
    if (indicator.kind === "fill") {
      series[id] = Object.fromEntries(comunas.map((c) => [c, indicator.comunaValue(mapData, c)]));
    } else if (id === "hospitals" || id === "coolSpaces") {
      const points = id === "hospitals" ? hospitals : shelters;
      series[id] = Object.fromEntries(
        comunas.map((c) => [c, points.filter((f) => String(f.properties.comuna) === c).length]),
      );
    }
  }
  return series;
}

/**
 * Values of every radio-level indicator for the given radios. `load` returns the
 * raw entries of an indicator's own file, keyed by radio code.
 */
export function buildRadioSeries(
  radioIds: readonly string[],
  load: (id: IndicatorId) => Record<string, unknown>,
): ProfileSeries {
  const series: ProfileSeries = {};
  for (const id of profiledIndicatorIds()) {
    if (!isRadioLayer(id)) continue;
    const spec = getRadioSpec(id);
    const entries = load(id);
    series[id] = Object.fromEntries(
      radioIds.map((rid) => [rid, entries[rid] === undefined ? null : spec.value(entries[rid])]),
    );
  }
  return series;
}

/**
 * Straight-line distance in metres from each radio's centre to the nearest
 * shelter and the nearest hospital. A radio with no centre gets null.
 */
export function buildRadioDistanceSeries(
  radios: readonly { id: string; geometry: AreaGeometry }[],
  shelters: readonly LngLat[],
  hospitals: readonly LngLat[],
): Partial<Record<DistanceId, Series>> {
  const shelterSeries: Series = {};
  const hospitalSeries: Series = {};
  for (const radio of radios) {
    const centre = areaCentroid(radio.geometry);
    shelterSeries[radio.id] = centre ? nearestMeters(centre, shelters) : null;
    hospitalSeries[radio.id] = centre ? nearestMeters(centre, hospitals) : null;
  }
  return { shelterDistance: shelterSeries, hospitalDistance: hospitalSeries };
}
