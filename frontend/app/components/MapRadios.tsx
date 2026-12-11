import { canvas } from "leaflet";
import { useEffect, useMemo } from "react";
import { GeoJSON, Pane, useMap } from "react-leaflet";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import type { RadioBoundaries } from "../types/map";
import {
  formatNumber,
  getRadioSpec,
  getScale,
  indicators,
  scaleOpacity,
  type RadioLayer,
} from "../indicators";
import { buildMapData } from "../utils/mapData";
import { useLanguage } from "../language";

const PANE = "radios";

/** Census radios shaded by the active layer, drawn on canvas because of their number. */
export default function MapRadios({
  datasets,
  layer,
}: {
  datasets: DatasetsResult;
  layer: RadioLayer | null;
}) {
  const boundaries = datasets.radios?.data as RadioBoundaries | null;
  const values = layer
    ? (datasets[getRadioSpec(layer).datasetKey]?.data as Record<string, unknown> | null)
    : null;
  if (!layer || !boundaries || !values) return null;

  return (
    <RadiosLayer
      key={layer}
      layer={layer}
      boundaries={boundaries}
      values={values}
      datasets={datasets}
    />
  );
}

function RadiosLayer({
  layer,
  boundaries,
  values,
  datasets,
}: {
  layer: RadioLayer;
  boundaries: RadioBoundaries;
  values: Record<string, unknown>;
  datasets: DatasetsResult;
}) {
  const { language } = useLanguage();
  const spec = getRadioSpec(layer);
  const indicator = indicators[layer];
  const scale = getScale(layer, true);
  const mapData = useMemo(() => buildMapData(datasets), [datasets]);
  const map = useMap();
  // The pane is destroyed with this component, so the renderer must be too;
  // a reused renderer would keep drawing into the removed pane.
  const renderer = useMemo(() => canvas({ pane: PANE }), []);
  useEffect(() => () => void map.removeLayer(renderer), [map, renderer]);

  return (
    <Pane name={PANE} style={{ zIndex: 390 }}>
      <GeoJSON
        key={language}
        data={boundaries}
        // react-leaflet's types omit `renderer`, but Leaflet applies it to every polygon.
        {...{ renderer }}
        style={(feature) => {
          const entry = values[String(feature?.properties?.id)];
          const value = entry === undefined ? null : spec.value(entry);
          return {
            color: "#52525b",
            weight: 0.4,
            opacity: 0.6,
            fillColor: value == null ? "#e4e4e7" : scale.color,
            fillOpacity: value == null ? 0.7 : scaleOpacity(scale, value),
          };
        }}
        onEachFeature={(feature, layerOnMap) => {
          const { id, comuna } = feature.properties;
          const entry = values[id];
          const lines = [`Comuna ${comuna}`];
          lines.push(
            ...(entry === undefined
              ? [language === "es" ? "Sin datos" : "No data"]
              : spec.describe(entry, language)),
          );
          const comunaValue = indicator.comunaValue(mapData, String(comuna));
          if (comunaValue !== null) {
            const shown = `${formatNumber(comunaValue, language, indicator.digits)}${indicator.unit}`;
            lines.push(language === "es" ? `Toda la comuna: ${shown}` : `Whole comuna: ${shown}`);
          }
          const content = document.createElement("span");
          content.innerHTML = lines.join("<br>");
          layerOnMap.bindTooltip(content, { sticky: true });
        }}
      />
    </Pane>
  );
}
