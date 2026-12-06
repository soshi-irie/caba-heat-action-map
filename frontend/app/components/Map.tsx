"use client";

import { MapContainer, TileLayer, ZoomControl } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";
import "leaflet-defaulticon-compatibility";
import MapComunas from "./MapComunas";
import MapTrees from "./MapTrees";
import MapHospitals from "./MapHospitals";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import type { MapColorLayer, SelectedDatasets } from "../types/map";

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
}: {
  selectedDatasets: SelectedDatasets;
  colorLayer: MapColorLayer;
  datasets: DatasetsResult;
}) {
  return (
    <>
      <MapContainer
        center={[-34.6037, -58.3816]}
        zoom={12}
        minZoom={11}
        // Restrict to CABA
        maxBounds={[
          [-34.71, -58.56],
          [-34.52, -58.33],
        ]}
        maxBoundsViscosity={1}
        scrollWheelZoom={false}
        zoomControl={false}
        className="h-[70vh] min-h-125 w-full"
      >
        <TileLayer
          attribution='&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ZoomControl zoomInTitle="Acercar" zoomOutTitle="Alejar" />
        <MapComunas
          datasets={datasets}
          selectedDatasets={selectedDatasets}
          colorLayer={colorLayer}
        />
        <MapTrees datasets={datasets} selected={selectedDatasets.streetTrees} />
        <MapHospitals datasets={datasets} selected={selectedDatasets.hospitals} />
      </MapContainer>
      {datasets.communas.error && (
        <p role="alert">
          No se pudieron cargar los límites de las comunas. Recargá la página.
        </p>
      )}
    </>
  );
}
