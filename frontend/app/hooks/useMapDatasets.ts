import { useJsonData } from "./useJsonData";

/** Configuration for a dataset to be loaded by useMapDatasets */
export interface DatasetConfig {
  /** URL endpoint to fetch the dataset from */
  url: string;
  /** Whether this dataset should be fetched */
  enabled: boolean;
}

/** Result of a single dataset load, containing data and error state */
export interface DatasetResult<T = unknown> {
  /** The fetched data, or null if loading or not enabled */
  data: T | null;
  /** True if the fetch failed */
  error: boolean;
}

/** Map of dataset names to their load results */
export interface DatasetsResult {
  [key: string]: DatasetResult;
}

/**
 * Loads multiple datasets conditionally based on configuration.
 * Only fetches datasets where enabled is true, optimizing network usage.
 *
 * @param {Record<string, DatasetConfig>} config - Object mapping dataset names to their config
 * @returns {DatasetsResult} Object with same keys as config, containing data and error states
 *
 * @example
 * const datasets = useMapDatasets({
 *   communas: { url: "/comunas.json", enabled: true },
 *   elderly: { url: "/elderly-population.json", enabled: showElderly },
 * });
 */
export function useMapDatasets(
  config: Record<string, DatasetConfig>,
): DatasetsResult {
  const datasets: DatasetsResult = {};

  Object.entries(config).forEach(([key, { url, enabled }]) => {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const { data, error } = useJsonData(enabled ? url : "");
    datasets[key] = { data, error };
  });

  return datasets;
}
