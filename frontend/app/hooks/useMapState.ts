import { useMemo, useState } from "react";
import { useLanguage } from "../language";
import { calculateHospitalRates } from "../utils/hospitalRate";
import {
  getRadioSpec,
  indicators,
  isRadioLayer,
  type RadioLayer,
} from "../indicators";
import { useMapDatasets } from "./useMapDatasets";
import type {
  DetailLevel,
  GreenSpaceData,
  MapColorLayer,
  SelectedDatasets,
} from "../types/map";

const NO_LAYERS_SELECTED: SelectedDatasets = {
  elderlyPercentage: false,
  surfaceTemperature: false,
  vegetation: false,
  greenSpace: false,
  streetTrees: false,
  hospitals: false,
  hospitalRate: false,
  coolSpaces: false,
  unmetAccess: false,
};

/**
 * Owns layer selection, dataset fetching, and the derived availability and
 * error state shared by the sidebar and the map.
 */
export function useMapState() {
  const { language } = useLanguage();
  const [selectedDatasets, setSelectedDatasets] =
    useState<SelectedDatasets>(NO_LAYERS_SELECTED);
  const [colorLayer, setColorLayer] = useState<MapColorLayer>("none");
  const [radioDetail, setRadioDetail] = useState<DetailLevel>("radio");
  const wantedRadioLayer: RadioLayer | null =
    isRadioLayer(colorLayer) &&
    selectedDatasets[colorLayer] &&
    radioDetail === "radio"
      ? colorLayer
      : null;

  function toggleLayer(layer: keyof SelectedDatasets, enabled: boolean) {
    setSelectedDatasets((previous) => ({ ...previous, [layer]: enabled }));
    // Overlays (grid, points) never drive the comuna shading.
    if (indicators[layer].kind !== "fill") return;
    setColorLayer((previous) =>
      enabled ? (layer as MapColorLayer) : previous === layer ? "none" : previous,
    );
  }

  const datasets = useMapDatasets({
    communas: { url: "/comunas.json", enabled: true },
    elderly: {
      url: "/elderly-population.json",
      enabled: selectedDatasets.elderlyPercentage,
    },
    elderlyCounts: {
      url: "/elderly-population-comunas.json",
      enabled: selectedDatasets.elderlyPercentage,
    },
    surfaceTemperature: {
      url: "/surface-temperature.json",
      enabled: selectedDatasets.surfaceTemperature,
    },
    vegetation: {
      url: "/vegetation.json",
      enabled: selectedDatasets.vegetation,
    },
    greenSpace: {
      url: "/green-spaces.json",
      enabled: selectedDatasets.greenSpace,
    },
    streetTrees: {
      url: "/street-trees-comunas.json",
      enabled: selectedDatasets.streetTrees,
    },
    hospitals: {
      url: "/refes-hospitals.geojson",
      enabled: selectedDatasets.hospitals || selectedDatasets.hospitalRate,
    },
    totalPopulation: {
      url: "/population-2022.json",
      enabled: selectedDatasets.hospitalRate,
    },
    unmetAccess: {
      url: "/access-comunas.json",
      enabled: selectedDatasets.unmetAccess,
    },
    coolSpaces: {
      url: "/cool-spaces.geojson",
      enabled: selectedDatasets.coolSpaces,
    },
    radios: { url: "/radios.geojson", enabled: wantedRadioLayer !== null },
    elderlyRadios: {
      url: getRadioSpec("elderlyPercentage").url,
      enabled: wantedRadioLayer === "elderlyPercentage",
    },
    surfaceTemperatureRadios: {
      url: getRadioSpec("surfaceTemperature").url,
      enabled: wantedRadioLayer === "surfaceTemperature",
    },
    vegetationRadios: {
      url: getRadioSpec("vegetation").url,
      enabled: wantedRadioLayer === "vegetation",
    },
    unmetAccessRadios: {
      url: getRadioSpec("unmetAccess").url,
      enabled: wantedRadioLayer === "unmetAccess",
    },
    streetTreesRadios: {
      url: getRadioSpec("streetTrees").url,
      enabled: wantedRadioLayer === "streetTrees",
    },
  });

  const hospitalRate = useMemo(
    () =>
      datasets.hospitals.data !== null && datasets.totalPopulation.data !== null
        ? calculateHospitalRates(
            datasets.hospitals.data,
            datasets.totalPopulation.data,
            language,
          )
        : null,
    [datasets.hospitals.data, datasets.totalPopulation.data, language],
  );

  const hospitalRateError =
    datasets.hospitals.error ||
    datasets.totalPopulation.error ||
    hospitalRate?.error;

  const errors = {
    elderlyPercentage: datasets.elderly.error,
    surfaceTemperature: datasets.surfaceTemperature.error,
    vegetation: datasets.vegetation.error,
    greenSpace: datasets.greenSpace.error,
    streetTrees: datasets.streetTrees.error,
    hospitals: datasets.hospitals.error,
    hospitalRate: hospitalRateError,
    coolSpaces: datasets.coolSpaces.error,
    unmetAccess: datasets.unmetAccess.error,
  };
  const radioValues = wantedRadioLayer
    ? datasets[getRadioSpec(wantedRadioLayer).datasetKey]
    : null;
  const radioLayerError =
    wantedRadioLayer !== null &&
    (datasets.radios.error || Boolean(radioValues?.error));
  const radioLayer =
    wantedRadioLayer !== null &&
    !radioLayerError &&
    datasets.radios.data !== null &&
    radioValues?.data !== null
      ? wantedRadioLayer
      : null;

  const availableDatasets: SelectedDatasets = {
    elderlyPercentage:
      selectedDatasets.elderlyPercentage &&
      !errors.elderlyPercentage &&
      datasets.elderly.data !== null,
    surfaceTemperature:
      selectedDatasets.surfaceTemperature &&
      !errors.surfaceTemperature &&
      datasets.surfaceTemperature.data !== null,
    vegetation:
      selectedDatasets.vegetation &&
      !errors.vegetation &&
      datasets.vegetation.data !== null,
    greenSpace:
      selectedDatasets.greenSpace &&
      !errors.greenSpace &&
      datasets.greenSpace.data !== null,
    streetTrees:
      selectedDatasets.streetTrees &&
      !errors.streetTrees &&
      datasets.streetTrees.data !== null,
    hospitals:
      selectedDatasets.hospitals &&
      !errors.hospitals &&
      datasets.hospitals.data !== null,
    hospitalRate:
      selectedDatasets.hospitalRate &&
      !errors.hospitalRate &&
      hospitalRate?.data != null,
    coolSpaces:
      selectedDatasets.coolSpaces &&
      !errors.coolSpaces &&
      datasets.coolSpaces.data !== null,
    unmetAccess:
      selectedDatasets.unmetAccess &&
      !errors.unmetAccess &&
      datasets.unmetAccess.data !== null,
  };

  const datasetStatuses = [
    { enabled: true, result: datasets.communas },
    {
      enabled: selectedDatasets.surfaceTemperature,
      result: datasets.surfaceTemperature,
    },
    { enabled: selectedDatasets.vegetation, result: datasets.vegetation },
    { enabled: selectedDatasets.greenSpace, result: datasets.greenSpace },
    { enabled: selectedDatasets.streetTrees, result: datasets.streetTrees },
    { enabled: selectedDatasets.elderlyPercentage, result: datasets.elderly },
    { enabled: selectedDatasets.elderlyPercentage, result: datasets.elderlyCounts },
    {
      enabled: selectedDatasets.hospitals || selectedDatasets.hospitalRate,
      result: datasets.hospitals,
    },
    {
      enabled: selectedDatasets.hospitalRate,
      result: datasets.totalPopulation,
    },
    { enabled: selectedDatasets.coolSpaces, result: datasets.coolSpaces },
    { enabled: selectedDatasets.unmetAccess, result: datasets.unmetAccess },
    { enabled: wantedRadioLayer !== null, result: datasets.radios },
    ...(radioValues ? [{ enabled: true, result: radioValues }] : []),
  ];
  const loading = datasetStatuses.some(
    ({ enabled, result }) => enabled && !result.error && result.data === null,
  );

  const mapDatasets = {
    ...datasets,
    hospitalRate: {
      data: hospitalRate?.data ?? null,
      error: Boolean(hospitalRateError),
    },
  };

  const greenSpaceYear = (datasets.greenSpace.data as GreenSpaceData | null)?.[0]
    ?.year;

  return {
    selectedDatasets,
    availableDatasets,
    colorLayer,
    setColorLayer,
    radioDetail,
    setRadioDetail,
    radioLayer,
    radioLayerError,
    toggleLayer,
    errors,
    hospitalRateErrors: {
      hospitals: datasets.hospitals.error,
      totalPopulation: datasets.totalPopulation.error,
      calculation: hospitalRate?.error,
    },
    loading,
    mapDatasets,
    greenSpaceYear,
  };
}

export type MapState = ReturnType<typeof useMapState>;
