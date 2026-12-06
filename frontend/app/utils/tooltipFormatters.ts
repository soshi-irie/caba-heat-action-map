import type {
  DatasetFormatter,
  SurfaceTemperatureData,
  VegetationData,
  MapData,
  SelectedDatasets,
  PopulationData,
  GreenSpaceData,
  HospitalRateData,
  ComunaDataset,
} from "../types/map";

/**
 * Maps display keys to their corresponding data in mapData.
 */
export const datasetKeyMap: Record<
  ComunaDataset,
  (mapData: MapData) => unknown
> = {
  elderlyPercentage: (mapData) => mapData.elderlyPercentage,
  surfaceTemperature: (mapData) => mapData.surfaceTemperature,
  vegetation: (mapData) => mapData.vegetation,
  greenSpace: (mapData) => mapData.greenSpace,
  hospitalRate: (mapData) => mapData.hospitalRate,
};

/**
 * Registry of formatters for tooltip display.
 * Each formatter handles one dataset type and knows how to format it.
 */
export const tooltipFormatters: DatasetFormatter[] = [
  {
    key: "elderlyPercentage",
    format: (data: unknown, id: string) => {
      const populationData = data as PopulationData | null;
      const percentage = populationData?.[id];
      return percentage === undefined
        ? "65 años y más: sin datos"
        : `${percentage.toLocaleString("es-AR")}% de 65 años y más`;
    },
  },
  {
    key: "surfaceTemperature",
    format: (data: unknown, id: string) => {
      const temperatureData = data as SurfaceTemperatureData | null;
      const measurement = temperatureData?.comunas[id]?.surface_temperature_c;
      if (measurement?.mean == null) {
        return "Temperatura de la superficie: sin datos";
      }
      const value = measurement.mean.toLocaleString("es-AR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
      const coverage = Math.round(measurement.coverage * 100);
      return `Temperatura de la superficie: ${value} °C (${coverage}% de cobertura)`;
    },
  },
  {
    key: "greenSpace",
    format: (data: unknown, id: string) => {
      const record = (data as GreenSpaceData | null)?.find(
        (entry) => String(entry.comuna) === id,
      );
      return record
        ? `Espacios verdes: ${record.green_space_hectares_per_1000_inhabitants.toLocaleString("es-AR", { maximumFractionDigits: 20 })} ha por cada 1.000 habitantes (${record.year})`
        : "Espacios verdes: sin datos";
    },
  },
  {
    key: "hospitalRate",
    format: (data: unknown, id: string) => {
      const rate = (data as HospitalRateData | null)?.[id];
      return rate
        ? `Establecimientos con internación mapeados: ${rate.per100000.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por cada 100.000 habitantes (${rate.count.toLocaleString("es-AR")} establecimientos; población de 2022: ${rate.population.toLocaleString("es-AR")})`
        : "Establecimientos con internación mapeados: sin datos";
    },
  },
  {
    key: "vegetation",
    format: (data: unknown, id: string) => {
      const vegetationData = data as VegetationData | null;
      const measurement = vegetationData?.comunas[id]?.ndvi;
      if (measurement?.mean == null) {
        return "NDVI: sin datos";
      }
      const value = measurement.mean.toLocaleString("es-AR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const coverage = Math.round(measurement.coverage * 100);
      return `NDVI: ${value} (${coverage}% de cobertura)`;
    },
  },
];

/**
 * Creates a tooltip element showing comuna data based on selected datasets.
 * Uses the formatter registry to display each enabled dataset.
 *
 * @param {string | number} comuna - The comuna ID
 * @param {MapData} mapData - Object containing all map datasets
 * @param {SelectedDatasets} selectedDatasets - Flags controlling which data to display
 * @returns {HTMLSpanElement} DOM element ready to be added to a Leaflet layer
 */
export function createComunaTooltip(
  comuna: string | number,
  mapData: MapData,
  selectedDatasets: SelectedDatasets,
): HTMLSpanElement {
  const details = tooltipFormatters
    .filter((f) => selectedDatasets[f.key])
    .map((f) => f.format(datasetKeyMap[f.key](mapData), String(comuna)));

  const tooltip = document.createElement("span");
  tooltip.innerHTML = `Comuna ${comuna}${details.length ? `:<br>${details.join("<br>")}` : ""}`;
  return tooltip;
}
