"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useLanguage } from "../language";
import type { MapColorLayer, SelectedDatasets } from "../types/map";
import type { MapState } from "../hooks/useMapState";
import {
  colorIndicatorIds,
  type ColorIndicator,
  groups,
  indicators,
  isRadioLayer,
  type IndicatorId,
} from "../indicators";
import Legend from "./Legend";
import References from "./References";

function LayerCheckbox({
  layer,
  label,
  state,
  error,
}: {
  layer: keyof SelectedDatasets;
  label: string;
  state: MapState;
  error?: ReactNode;
}) {
  return (
    <>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={state.selectedDatasets[layer]}
          onChange={(event) => state.toggleLayer(layer, event.target.checked)}
        />
        {label}
      </label>
      {state.selectedDatasets[layer] && error}
    </>
  );
}

function ColorRadio({
  layer,
  label,
  state,
}: {
  layer: MapColorLayer;
  label: string;
  state: MapState;
}) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="radio"
        name="map-color"
        checked={state.colorLayer === layer}
        onChange={() => state.setColorLayer(layer)}
      />
      {label}
    </label>
  );
}

export default function Sidebar({ state }: { state: MapState }) {
  const { language } = useLanguage();
  const es = language === "es";
  const { selectedDatasets, errors, hospitalRateErrors } = state;

  const loadError = (failed: boolean | undefined | string) =>
    failed ? (
      <p role="alert" className="text-xs text-red-600">
        {es ? "No se pudieron cargar los datos." : "Could not load data."}
      </p>
    ) : null;

  const hospitalRateError = errors.hospitalRate ? (
    <div role="alert" className="space-y-1 text-xs text-red-600">
      {hospitalRateErrors.hospitals && (
        <p>
          {es
            ? "No se pudieron cargar los datos de establecimientos de salud."
            : "Could not load healthcare facility data."}
        </p>
      )}
      {hospitalRateErrors.totalPopulation && (
        <p>
          {es
            ? "No se pudieron cargar los datos de población total de 2022."
            : "Could not load 2022 total population data."}
        </p>
      )}
      {hospitalRateErrors.calculation && <p>{hospitalRateErrors.calculation}</p>}
    </div>
  ) : null;

  const layerIds = Object.keys(indicators) as IndicatorId[];
  const coloringIds = colorIndicatorIds.filter((id) => selectedDatasets[id]);

  return (
    <aside className="flex max-h-1/2 w-full flex-col overflow-x-hidden overflow-y-auto p-8 md:max-h-none md:w-100 md:shrink-0 dark:border-zinc-700">
      <h2 className="text-lg font-semibold">
        {es ? "Datos del mapa" : "Map data"}
      </h2>
      <fieldset className="mt-4 space-y-3">
        <legend className="font-medium">
          {es ? "Capas del mapa" : "Map layers"}
        </legend>
        <label className="flex items-center gap-2 opacity-60">
          <input type="checkbox" />
          {es ? "Índice de vulnerabilidad al calor" : "Heat vulnerability index"}
        </label>
        {groups.map((group) => (
          <details key={group.id} open>
            <summary className="cursor-pointer font-medium">
              {group.label[language]}
            </summary>
            <div className="mt-2 space-y-3 pl-4">
              {layerIds
                .filter((id) => indicators[id].group === group.id)
                .map((id) => (
                  <LayerCheckbox
                    key={id}
                    layer={id}
                    label={indicators[id].label[language]}
                    state={state}
                    error={
                      id === "hospitalRate"
                        ? hospitalRateError
                        : loadError(errors[id])
                    }
                  />
                ))}
            </div>
          </details>
        ))}
      </fieldset>
      {coloringIds.length > 0 && (
        <fieldset className="mt-4 space-y-2">
          <legend className="font-medium">
            {es ? "Coloreado del mapa" : "Map coloring"}
          </legend>
          <p className="text-sm">
            {es
              ? "Los datos seleccionados también aparecen al pasar el cursor sobre cada comuna."
              : "Selected data also appears when hovering over each comuna."}
          </p>
          <ColorRadio layer="none" label={es ? "Ninguno" : "None"} state={state} />
          {coloringIds.map((id) => {
            const { label, colorLabel }: ColorIndicator = indicators[id];
            return (
              <ColorRadio
                key={id}
                layer={id}
                label={(colorLabel ?? label)[language]}
                state={state}
              />
            );
          })}
          {isRadioLayer(state.colorLayer) && (
            <div
              role="radiogroup"
              aria-label={es ? "Nivel de detalle" : "Level of detail"}
              className="space-y-1 pt-2 text-sm"
            >
              <p className="font-medium">
                {es ? "Nivel de detalle" : "Level of detail"}
              </p>
              {(["comuna", "radio"] as const).map((detail) => (
                <label key={detail} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="radio-detail"
                    checked={state.radioDetail === detail}
                    onChange={() => state.setRadioDetail(detail)}
                  />
                  {detail === "comuna"
                    ? "Comunas"
                    : es
                      ? "Radios censales"
                      : "Census radios"}
                </label>
              ))}
              {state.radioDetail === "radio" && state.radioLayerError && (
                <p role="alert" className="text-xs text-red-600">
                  {es ? "No se pudieron cargar los datos." : "Could not load data."}
                </p>
              )}
            </div>
          )}
        </fieldset>
      )}
      <Legend
        colorLayer={state.colorLayer}
        greenSpaceYear={state.greenSpaceYear}
        radioLayer={state.radioLayer}
      />
      {state.loading && (
        <p role="status" className="mt-auto pt-4 text-xs text-gray-600">
          {es ? "Cargando..." : "Loading..."}
        </p>
      )}
      <p className="mt-4 text-sm">
        <Link className="underline" href="/findings">
          {es ? "Hallazgos por comuna" : "Findings by comuna"}
        </Link>
      </p>
      <References
        selectedDatasets={selectedDatasets}
        radioLayer={state.radioLayer}
        dataYears={{ greenSpace: state.greenSpaceYear }}
      />
    </aside>
  );
}
