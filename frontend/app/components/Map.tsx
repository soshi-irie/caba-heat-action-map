"use client";

import { MapContainer, TileLayer, ZoomControl } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";
import "leaflet-defaulticon-compatibility";
import MapComunas from "./MapComunas";
import MapRadios from "./MapRadios";
import MapHospitals from "./MapHospitals";
import MapCoolSpaces from "./MapCoolSpaces";
import MapRegionPopup from "./MapRegionPopup";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import type { MapColorLayer, SelectedDatasets } from "../types/map";
import type { RadioLayer } from "../indicators";
import { useLanguage } from "../language";

/**
 * Interactive map of Buenos Aires showing comuna boundaries.
 * Receives datasets and renders the map with optional data layers.
 *
 * @param {Object} props - Component props
 * @param {SelectedDatasets} props.selectedDatasets - Which datasets are selected to display
 * @param {MapColorLayer} props.colorLayer - Dataset used for map colors
 * @param {DatasetsResult} props.datasets - Fetched boundaries and data layers
 * @returns {React.ReactNode} Map container
 */
export default function Map({
  selectedDatasets,
  colorLayer,
  datasets,
  radioLayer,
}: {
  selectedDatasets: SelectedDatasets;
  colorLayer: MapColorLayer;
  datasets: DatasetsResult;
  /** Layer shaded per census radio instead of per comuna, if any */
  radioLayer: RadioLayer | null;
}) {
  const { language } = useLanguage();
  const es = language === "es";
  return (
    <div className="flex h-full flex-col">
      <MapContainer
        center={[-34.6037, -58.3816]}
        zoom={12}
        minZoom={11}
        maxBoundsViscosity={1}
        scrollWheelZoom={false}
        zoomControl={false}
        className="min-h-0 w-full flex-1"
      >
        <TileLayer
          attribution={
            es
              ? '&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          }
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ZoomControl
          key={`zoom-${language}`}
          zoomInTitle={es ? "Acercar" : "Zoom in"}
          zoomOutTitle={es ? "Alejar" : "Zoom out"}
        />
        <MapRadios datasets={datasets} layer={radioLayer} />
        <MapComunas
          datasets={datasets}
          selectedDatasets={selectedDatasets}
          colorLayer={colorLayer}
          outlineOnly={radioLayer !== null}
        />
        <MapHospitals
          datasets={datasets}
          selected={selectedDatasets.hospitals}
        />
        <MapCoolSpaces
          datasets={datasets}
          selected={selectedDatasets.coolSpaces}
        />
        <MapRegionPopup
          datasets={datasets}
          selectedDatasets={selectedDatasets}
          radioLayer={radioLayer}
        />
      </MapContainer>
      {datasets.communas.error && (
        <p role="alert">
          {es
            ? "No se pudieron cargar los límites de las comunas. Recargá la página."
            : "Could not load comuna boundaries. Reload the page."}
        </p>
      )}
    </div>
  );
}
