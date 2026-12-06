"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import {
  elderlyPopulationColor,
  elderlyPopulationScaleMax,
} from "./population-scale";
import { surfaceTemperatureScale, vegetationScale } from "./landsat-scale";
import { greenSpaceScale } from "./green-space-scale";
import { streetTreeScale } from "./utils/streetTreeGrid";
import { calculateHospitalRates, hospitalRateScale } from "./utils/hospitalRate";
import { useMapDatasets } from "./hooks/useMapDatasets";
import References from "./components/References";
import type {
  MapColorLayer,
  SelectedDatasets,
  PopulationData,
  GreenSpaceData,
} from "./types/map";

const Map = dynamic(() => import("./components/Map"), {
  ssr: false,
  loading: () => <p className="p-4">Cargando el mapa...</p>,
});

export default function Page() {
  const [selectedDatasets, setSelectedDatasets] = useState<SelectedDatasets>({
    elderlyPercentage: false,
    surfaceTemperature: false,
    vegetation: false,
    greenSpace: false,
    streetTrees: false,
    hospitals: false,
    hospitalRate: false,
  });
  const [colorLayer, setColorLayer] = useState<MapColorLayer>("none");

  function toggleLayer(layer: keyof SelectedDatasets, enabled: boolean) {
    setSelectedDatasets((previous) => ({ ...previous, [layer]: enabled }));
    if (layer === "streetTrees" || layer === "hospitals") return;
    setColorLayer((previous) =>
      enabled ? layer : previous === layer ? "none" : previous,
    );
  }

  // Fetch datasets
  const datasets = useMapDatasets({
    communas: { url: "/comunas.json", enabled: true },
    elderly: {
      url: "/elderly-population.json",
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
      url: "/street-trees-grid.geojson",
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
  });

  const hospitalRate = useMemo(
    () =>
      datasets.hospitals.data !== null && datasets.totalPopulation.data !== null
        ? calculateHospitalRates(datasets.hospitals.data, datasets.totalPopulation.data)
        : null,
    [datasets.hospitals.data, datasets.totalPopulation.data],
  );
  const landsatScale =
    colorLayer === "surfaceTemperature"
      ? surfaceTemperatureScale
      : vegetationScale;

  // Extract error states and data
  const elderlyPercentageByComuna = datasets.elderly
    .data as PopulationData | null;
  const elderlyPercentageError = datasets.elderly.error;
  const surfaceTemperatureError = datasets.surfaceTemperature.error;
  const vegetationError = datasets.vegetation.error;
  const greenSpaceError = datasets.greenSpace.error;
  const streetTreesError = datasets.streetTrees.error;
  const hospitalsError = datasets.hospitals.error;
  const hospitalRateError =
    hospitalsError || datasets.totalPopulation.error || hospitalRate?.error;
  const greenSpaceData = datasets.greenSpace.data as GreenSpaceData | null;
  const greenSpaceYear = greenSpaceData?.[0]?.year;
  const availableDatasets: SelectedDatasets = {
    elderlyPercentage:
      selectedDatasets.elderlyPercentage &&
      !elderlyPercentageError &&
      elderlyPercentageByComuna !== null,
    surfaceTemperature:
      selectedDatasets.surfaceTemperature &&
      !surfaceTemperatureError &&
      datasets.surfaceTemperature.data !== null,
    vegetation:
      selectedDatasets.vegetation &&
      !vegetationError &&
      datasets.vegetation.data !== null,
    greenSpace:
      selectedDatasets.greenSpace &&
      !greenSpaceError &&
      datasets.greenSpace.data !== null,
    streetTrees:
      selectedDatasets.streetTrees &&
      !streetTreesError &&
      datasets.streetTrees.data !== null,
    hospitals:
      selectedDatasets.hospitals &&
      !hospitalsError &&
      datasets.hospitals.data !== null,
    hospitalRate:
      selectedDatasets.hospitalRate &&
      !hospitalRateError &&
      hospitalRate?.data != null,
  };

  const datasetStatuses = [
    { enabled: true, result: datasets.communas },
    {
      enabled: selectedDatasets.surfaceTemperature,
      result: datasets.surfaceTemperature,
    },
    {
      enabled: selectedDatasets.vegetation,
      result: datasets.vegetation,
    },
    {
      enabled: selectedDatasets.greenSpace,
      result: datasets.greenSpace,
    },
    {
      enabled: selectedDatasets.streetTrees,
      result: datasets.streetTrees,
    },
    {
      enabled: selectedDatasets.elderlyPercentage,
      result: datasets.elderly,
    },
    {
      enabled: selectedDatasets.hospitals || selectedDatasets.hospitalRate,
      result: datasets.hospitals,
    },
    {
      enabled: selectedDatasets.hospitalRate,
      result: datasets.totalPopulation,
    },
  ];
  const loading = datasetStatuses.some(
    ({ enabled, result }) => enabled && !result.error && result.data === null,
  );
  return (
    <main className="flex flex-1 flex-col">
      <header className="p-4">
        <h1 className="text-[2rem] font-semibold">
          Observatorio de Vulnerabilidad al Calor de Buenos Aires
        </h1>
      </header>
      <div className="flex min-h-200 flex-1 flex-col gap-4 p-4 md:flex-row">
        <aside className="flex w-full flex-col rounded border border-zinc-300 p-4 md:w-72 md:shrink-0 dark:border-zinc-700">
          <h2 className="text-lg font-semibold">Datos del mapa</h2>
          <fieldset className="mt-4 space-y-3">
            <legend className="font-medium">Capas del mapa</legend>
            <label className="flex items-center gap-2 opacity-60">
              <input type="checkbox" />
              Índice de vulnerabilidad al calor
            </label>
            <details open>
              <summary className="cursor-pointer font-medium">Ambiente</summary>
              <div className="mt-2 space-y-3 pl-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedDatasets.surfaceTemperature}
                    onChange={(event) =>
                      toggleLayer("surfaceTemperature", event.target.checked)
                    }
                  />
                  Temperatura de la superficie
                </label>
                {selectedDatasets.surfaceTemperature && surfaceTemperatureError && (
                  <p role="alert" className="text-xs text-red-600">No se pudieron cargar los datos.</p>
                )}
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedDatasets.vegetation}
                    onChange={(event) =>
                      toggleLayer("vegetation", event.target.checked)
                    }
                  />
                  Vegetación (NDVI)
                </label>
                {selectedDatasets.vegetation && vegetationError && (
                  <p role="alert" className="text-xs text-red-600">No se pudieron cargar los datos.</p>
                )}
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedDatasets.greenSpace}
                    onChange={(event) =>
                      toggleLayer("greenSpace", event.target.checked)
                    }
                  />
                  Espacios verdes por habitante
                </label>
                {selectedDatasets.greenSpace && greenSpaceError && (
                  <p role="alert" className="text-xs text-red-600">No se pudieron cargar los datos.</p>
                )}
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedDatasets.streetTrees}
                    onChange={(event) =>
                      toggleLayer("streetTrees", event.target.checked)
                    }
                  />
                  Arbolado público (2017–2018)
                </label>
                {selectedDatasets.streetTrees && streetTreesError && (
                  <p role="alert" className="text-xs text-red-600">No se pudieron cargar los datos.</p>
                )}
              </div>
            </details>
            <details open>
              <summary className="cursor-pointer font-medium">Demografía</summary>
              <div className="mt-2 space-y-3 pl-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedDatasets.elderlyPercentage}
                    onChange={(event) =>
                      toggleLayer("elderlyPercentage", event.target.checked)
                    }
                  />
                  Población de 65 años y más (2022)
                </label>
                {selectedDatasets.elderlyPercentage && elderlyPercentageError && (
                  <p role="alert" className="text-xs text-red-600">No se pudieron cargar los datos.</p>
                )}
              </div>
            </details>
            <details open>
              <summary className="cursor-pointer font-medium">Establecimientos</summary>
              <div className="mt-2 space-y-3 pl-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedDatasets.hospitals}
                    onChange={(event) =>
                      toggleLayer("hospitals", event.target.checked)
                    }
                  />
                  Establecimientos de salud
                </label>
                {selectedDatasets.hospitals && hospitalsError && (
                  <p role="alert" className="text-xs text-red-600">No se pudieron cargar los datos.</p>
                )}
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedDatasets.hospitalRate}
                    onChange={(event) =>
                      toggleLayer("hospitalRate", event.target.checked)
                    }
                  />
                  Establecimientos con internación por cada 100.000 habitantes
                </label>
                {selectedDatasets.hospitalRate && hospitalRateError && (
                  <div role="alert" className="space-y-1 text-xs text-red-600">
                    {hospitalsError && <p>No se pudieron cargar los datos de establecimientos de salud.</p>}
                    {datasets.totalPopulation.error && <p>No se pudieron cargar los datos de población total de 2022.</p>}
                    {hospitalRate?.error && <p>{hospitalRate.error}</p>}
                  </div>
                )}
              </div>
            </details>
          </fieldset>
          {(selectedDatasets.elderlyPercentage ||
            selectedDatasets.surfaceTemperature ||
            selectedDatasets.vegetation ||
            selectedDatasets.greenSpace ||
            selectedDatasets.hospitalRate) && (
            <fieldset className="mt-4 space-y-2">
              <legend className="font-medium">Coloreado del mapa</legend>
              <p className="text-sm">
                Los datos seleccionados también aparecen al pasar el cursor sobre cada comuna.
              </p>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="map-color"
                  checked={colorLayer === "none"}
                  onChange={() => setColorLayer("none")}
                />
                Ninguno
              </label>
              {selectedDatasets.elderlyPercentage && (
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="map-color"
                    checked={colorLayer === "elderlyPercentage"}
                    onChange={() => setColorLayer("elderlyPercentage")}
                  />
                  Población de 65 años y más
                </label>
              )}
              {selectedDatasets.surfaceTemperature && (
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="map-color"
                    checked={colorLayer === "surfaceTemperature"}
                    onChange={() => setColorLayer("surfaceTemperature")}
                  />
                  Temperatura de la superficie
                </label>
              )}
              {selectedDatasets.vegetation && (
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="map-color"
                    checked={colorLayer === "vegetation"}
                    onChange={() => setColorLayer("vegetation")}
                  />
                  Vegetación (NDVI)
                </label>
              )}
              {selectedDatasets.greenSpace && (
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="map-color"
                    checked={colorLayer === "greenSpace"}
                    onChange={() => setColorLayer("greenSpace")}
                  />
                  Espacios verdes por habitante
                </label>
              )}
              {selectedDatasets.hospitalRate && (
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="map-color"
                    checked={colorLayer === "hospitalRate"}
                    onChange={() => setColorLayer("hospitalRate")}
                  />
                  Establecimientos con internación por cada 100.000 habitantes
                </label>
              )}
            </fieldset>
          )}
          {colorLayer === "elderlyPercentage" && (
            <div className="mt-4">
              <div
                aria-hidden="true"
                className="h-4 border border-zinc-400"
                style={{
                  background: `linear-gradient(to right, transparent, ${elderlyPopulationColor})`,
                }}
              />
              <div className="flex justify-between text-sm">
                <span>0%</span>
                <span>{elderlyPopulationScaleMax / 2}%</span>
                <span>{elderlyPopulationScaleMax}%+</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 border border-zinc-400 bg-zinc-200 opacity-70"
                />
                Sin datos
              </div>
              <p className="mt-3 text-sm">
                Porcentaje de la población en viviendas particulares, censo 2022.
                Los valores iguales o superiores al {elderlyPopulationScaleMax}%
                se muestran en rojo intenso.
              </p>
            </div>
          )}
          {(colorLayer === "surfaceTemperature" ||
            colorLayer === "vegetation") && (
            <div className="mt-4">
              <div
                aria-hidden="true"
                className="h-4 border border-zinc-400"
                style={{
                  background: `linear-gradient(to right, transparent, ${landsatScale.color})`,
                }}
              />
              <div className="flex justify-between text-sm">
                <span>
                  {landsatScale.min.toLocaleString("es-AR")}
                  {colorLayer === "surfaceTemperature" ? " °C" : ""}
                </span>
                <span>
                  {landsatScale.max.toLocaleString("es-AR")}
                  {colorLayer === "surfaceTemperature" ? " °C" : ""}+
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 border border-zinc-400 bg-zinc-200 opacity-70"
                />
                Sin datos
              </div>
              <p className="mt-3 text-sm">
                Los valores fuera de esta escala se limitan para su visualización.
                La temperatura de la superficie mide el suelo, no el aire.
              </p>
            </div>
          )}
          {colorLayer === "greenSpace" && (
            <div className="mt-4">
              <p className="text-sm font-medium">
                Espacios verdes
                {greenSpaceYear != null ? ` (${greenSpaceYear})` : ""}
              </p>
              <div
                aria-hidden="true"
                className="h-4 border border-zinc-400"
                style={{
                  background: `linear-gradient(to right, transparent, ${greenSpaceScale.color})`,
                }}
              />
              <div className="flex justify-between text-sm">
                <span>{greenSpaceScale.min}</span>
                <span>{greenSpaceScale.max}+</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 border border-zinc-400 bg-zinc-200 opacity-70"
                />
                Sin datos
              </div>
              <p className="mt-3 text-sm">
                Hectáreas por cada 1.000 habitantes. Los valores iguales o
                superiores a {greenSpaceScale.max} se muestran con el color más intenso.
              </p>
            </div>
          )}
          {colorLayer === "hospitalRate" && (
            <div className="mt-4">
              <p className="text-sm font-medium">Establecimientos con internación mapeados por cada 100.000 habitantes</p>
              <div
                aria-hidden="true"
                className="h-4 border border-zinc-400"
                style={{
                  background: `linear-gradient(to right, transparent, ${hospitalRateScale.color})`,
                }}
              />
              <div className="flex justify-between text-sm">
                <span>0</span>
                <span>{hospitalRateScale.max}+</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 border border-zinc-400 bg-zinc-200 opacity-70"
                />
                Sin datos
              </div>
              <p className="mt-3 text-sm">
                Registros geocodificados de establecimientos con internación del
                REFES de 2019 divididos por la población del censo 2022. No se
                pudieron mapear 11 registros elegibles; la geocodificación y la
                asignación de comunas pueden ser imprecisas. Cero indica que no
                hay registros mapeados, no que no existan establecimientos. No
                es una medida de acceso a la salud ni de capacidad.
              </p>
            </div>
          )}
          {availableDatasets.streetTrees && (
            <div className="mt-4">
              <p className="text-sm font-medium">Arbolado público (2017–2018)</p>
              <div
                aria-hidden="true"
                className="h-4 border border-zinc-400"
                style={{
                  background: `linear-gradient(to right, color-mix(in srgb, ${streetTreeScale.color} 8%, transparent), color-mix(in srgb, ${streetTreeScale.color} 60%, transparent))`,
                }}
              />
              <div className="flex justify-between text-sm">
                <span>{streetTreeScale.min}</span>
                <span>{streetTreeScale.max.toLocaleString("es-AR")}+</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 border border-zinc-400 bg-zinc-200 opacity-50"
                />
                Sin datos de recuento
              </div>
              <p className="mt-3 text-sm">
                Árboles del arbolado público registrados por cuadrado de 1 km de
                lado; no es densidad de árboles ni cobertura de copa. Pasá el
                cursor o tocá un cuadrado para ver el recuento. Los cuadrados
                que no se muestran no necesariamente tienen cero árboles.
                Desactivá la capa de árboles para ver la información de las
                comunas que está debajo.
              </p>
            </div>
          )}
          {loading && (
            <p role="status" className="mt-auto pt-4 text-xs text-gray-600">
              Cargando...
            </p>
          )}
        </aside>
        <div className="min-w-0 flex-1">
          <Map
            selectedDatasets={availableDatasets}
            colorLayer={colorLayer}
            datasets={{
              ...datasets,
              hospitalRate: {
                data: hospitalRate?.data ?? null,
                error: Boolean(hospitalRateError),
              },
            }}
          />
          <References
            greenSpaceYear={greenSpaceYear}
            showHospitalRate={selectedDatasets.hospitalRate}
          />
        </div>
      </div>
    </main>
  );
}
