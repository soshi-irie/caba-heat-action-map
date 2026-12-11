import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Language } from "../language";
import type { LngLat } from "../geo.ts";
import { CRITERIA, findComunas, type FindingsResult, type ValuesByCriterion } from "../findings.ts";
import {
  profiledIndicatorIds,
  buildComunaSeries,
  buildProfile,
  buildRadioDistanceSeries,
  buildRadioSeries,
  type DistanceId,
  type Count,
  type ProfileSeries,
  type Series,
  type SectionView,
} from "../profileModel.ts";
import { getRadioSpec, isRadioLayer, type IndicatorId, type SourceId } from "../indicators";
import type { AccessComunaData, MapData, PopulationData } from "../types/map";
import { calculateHospitalRates } from "../utils/hospitalRate";

/**
 * Server-side loader for the profile pages. Reads the public data files once per
 * server process and assembles profiles with the shared model. Imported only by
 * server components and pages (it uses node:fs).
 */
const PUBLIC_DIR = path.join(process.cwd(), "public");
export const COMUNA_IDS = Array.from({ length: 15 }, (_, index) => index + 1);

type Feature = { type: "Feature"; properties: Record<string, unknown>; geometry: GeoJSON.Geometry };
type Collection = { features: Feature[] };

export type ProfilePage = {
  level: "comuna" | "radio";
  comuna: number;
  title: string;
  subtitle: string;
  sections: SectionView[];
  /** Outlines for the locator map: the region (radio only) and its comuna. */
  locator: { region: Feature | null; comuna: Feature | null };
};

type Store = Loaded;
type Loaded = {
  comunaSeries: ProfileSeries;
  radioSeries: ProfileSeries;
  radios: Map<string, Feature>;
  distances: Partial<Record<DistanceId, Series>>;
  comunas: Map<number, Feature>;
  smallRadios: Set<string>;
  comunaCounts: Record<string, Count>;
  radioCounts: Record<string, Count>;
  comunaAccess: Series;
  radioAccess: Series;
  wideRadios: Set<string>;
  accessByComuna: { comuna: number; elderly: number; unmet: number; share: number }[];
  years: Partial<Record<SourceId, string>>;
};

const readJson = async <T>(name: string): Promise<T> =>
  JSON.parse(await readFile(path.join(PUBLIC_DIR, name), "utf8")) as T;

async function load(): Promise<Loaded> {
  const [comunaCollection, radioCollection, elderly, temperature, vegetation, greenSpace, population, hospitals, shelters] =
    await Promise.all([
      readJson<Collection>("comunas.json"),
      readJson<Collection>("radios.geojson"),
      readJson<PopulationData>("elderly-population.json"),
      readJson<MapData["surfaceTemperature"]>("surface-temperature.json"),
      readJson<MapData["vegetation"]>("vegetation.json"),
      readJson<MapData["greenSpace"]>("green-spaces.json"),
      readJson<Record<string, number>>("population-2022.json"),
      readJson<Collection>("refes-hospitals.geojson"),
      readJson<Collection>("cool-spaces.geojson"),
    ]);
  const comunaCounts = await readJson<Record<string, Count & { percentage: number }>>(
    "elderly-population-comunas.json",
  );

  const comunaAccessFile = await readJson<AccessComunaData>("access-comunas.json");
  const rates = calculateHospitalRates(hospitals, population);
  const mapData: MapData = {
    elderlyPercentage: elderly,
    surfaceTemperature: temperature,
    vegetation,
    greenSpace,
    hospitalRate: rates.data,
    elderlyCounts: comunaCounts,
    unmetAccess: comunaAccessFile,
    streetTrees: null,
  };
  const comunaSeries = buildComunaSeries(
    mapData,
    hospitals.features as unknown as { properties: { comuna: number } }[],
    shelters.features as unknown as { properties: { comuna: number } }[],
  );

  // The per-radio file of every radio-level indicator, read once.
  const radioFiles: Partial<Record<IndicatorId, Record<string, unknown>>> = {};
  for (const id of profiledIndicatorIds().filter(isRadioLayer)) {
    radioFiles[id] = await readJson<Record<string, unknown>>(getRadioSpec(id).url.slice(1));
  }

  const radios = new Map(radioCollection.features.map((f) => [String(f.properties.id), f]));
  const radioSeries = buildRadioSeries([...radios.keys()], (id) => radioFiles[id] ?? {});
  const points = (collection: Collection): LngLat[] =>
    collection.features.map((f) => (f.geometry as unknown as { coordinates: LngLat }).coordinates);
  const distances = buildRadioDistanceSeries(
    radioCollection.features.map((f) => ({
      id: String(f.properties.id),
      geometry: f.geometry as unknown as Parameters<typeof buildRadioDistanceSeries>[0][number]["geometry"],
    })),
    points(shelters),
    points(hospitals),
  );
  const smallRadios = new Set(
    Object.entries(radioFiles.elderlyPercentage ?? {})
      .filter(([, entry]) => (entry as { small_population?: boolean }).small_population === true)
      .map(([id]) => id),
  );

  const radioCounts = Object.fromEntries(
    Object.entries(radioFiles.elderlyPercentage ?? {}).map(([id, entry]) => {
      const { elderly, total } = entry as Count;
      return [id, { elderly, total }];
    }),
  );

  const radioAccessFile = await readJson<Record<string, { unmet: number | null; wide: boolean }>>(
    "access-radios.json",
  );
  const radioAccess = Object.fromEntries(
    Object.entries(radioAccessFile).map(([id, entry]) => [id, entry.unmet]),
  );
  const wideRadios = new Set(
    Object.entries(radioAccessFile).filter(([, entry]) => entry.wide).map(([id]) => id),
  );
  const comunaAccess = Object.fromEntries(
    Object.entries(comunaAccessFile).map(([c, entry]) => [c, entry.unmet]),
  );
  const accessByComuna = Object.entries(comunaAccessFile)
    .map(([c, entry]) => ({
      comuna: Number(c),
      elderly: entry.elderly,
      unmet: entry.unmet,
      share: entry.unmet_share,
    }))
    .sort((a, b) => b.unmet - a.unmet);

  const greenYear = (greenSpace as { year?: number }[] | null)?.[0]?.year;
  return {
    comunaSeries,
    radioSeries,
    radios,
    distances,
    comunas: new Map(comunaCollection.features.map((f) => [Number(f.properties.comuna), f])),
    smallRadios,
    comunaCounts: Object.fromEntries(
      Object.entries(comunaCounts).map(([c, v]) => [c, { elderly: v.elderly, total: v.total }]),
    ),
    radioCounts,
    comunaAccess,
    radioAccess,
    wideRadios,
    accessByComuna,
    years: greenYear === undefined ? {} : { greenSpace: String(greenYear) },
  };
}

let loaded: Promise<Loaded> | null = null;
const data = () => (loaded ??= load());

export async function getComunaProfile(comuna: number, language: Language): Promise<ProfilePage | null> {
  const store = await data();
  const feature = store.comunas.get(comuna);
  if (!feature) return null;
  return {
    level: "comuna",
    comuna,
    title: `Comuna ${comuna}`,
    subtitle: language === "es" ? "Perfil de la comuna" : "Comuna profile",
    sections: buildProfile({
      level: "comuna",
      regionId: String(comuna),
      comunaId: comuna,
      series: store.comunaSeries,
      counts: store.comunaCounts,
      access: store.comunaAccess,
      years: store.years,
      language,
    }),
    locator: { region: null, comuna: feature },
  };
}

export async function getRadioProfile(id: string, language: Language): Promise<ProfilePage | null> {
  const store = await data();
  const feature = store.radios.get(id);
  if (!feature) return null;
  const comuna = Number(feature.properties.comuna);
  const population = Number(feature.properties.population);
  const es = language === "es";
  return {
    level: "radio",
    comuna,
    title: `${es ? "Radio censal" : "Census radio"} ${id}`,
    subtitle: `Comuna ${comuna} · ${population.toLocaleString(es ? "es-AR" : "en-US")} ${es ? "residentes (2022)" : "residents (2022)"}`,
    sections: buildProfile({
      level: "radio",
      regionId: id,
      comunaId: comuna,
      series: store.radioSeries,
      comunaSeries: store.comunaSeries,
      counts: store.radioCounts,
      comunaCounts: store.comunaCounts,
      access: store.radioAccess,
      accessApproximate: store.wideRadios.has(id),
      distanceSeries: store.distances,
      unreliable: store.smallRadios.has(id),
      years: store.years,
      language,
    }),
    locator: { region: feature, comuna: store.comunas.get(comuna) ?? null },
  };
}

/** Comuna findings (terciles, two rules), from the same comuna values as the profiles. */
export async function getFindings(): Promise<{
  result: FindingsResult;
  counts: Record<string, Count>;
  accessByComuna: Store["accessByComuna"];
}> {
  const store = await data();
  const values = Object.fromEntries(
    CRITERIA.map((criterion) => [criterion.id, store.comunaSeries[criterion.id]]),
  ) as ValuesByCriterion;
  return {
    result: findComunas(values),
    counts: store.comunaCounts,
    accessByComuna: store.accessByComuna,
  };
}
