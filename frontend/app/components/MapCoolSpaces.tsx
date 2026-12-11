import { divIcon } from "leaflet";
import { Marker, Popup } from "react-leaflet";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import type { CoolSpaceData } from "../types/map";
import { useLanguage } from "../language";

const coolSpaceIcon = divIcon({
  className: "cool-space-marker",
  iconSize: [10, 10],
  iconAnchor: [5, 5],
  popupAnchor: [0, -5],
});

export default function MapCoolSpaces({
  datasets,
  selected,
}: {
  datasets: DatasetsResult;
  selected: boolean;
}) {
  const { language } = useLanguage();
  const coolSpaces = datasets.coolSpaces.data as CoolSpaceData | null;
  if (!selected || !coolSpaces) return null;

  return coolSpaces.features.map(({ properties, geometry }) => (
    <Marker
      key={`${properties.id}-${language}`}
      position={[geometry.coordinates[1], geometry.coordinates[0]]}
      icon={coolSpaceIcon}
      title={properties.nombre}
      alt={properties.nombre}
    >
      <Popup
        eventHandlers={{
          add: (event) => {
            const closeButton = event.target.getElement()?.querySelector(".leaflet-popup-close-button");
            closeButton?.setAttribute("aria-label", language === "es" ? "Cerrar ventana" : "Close popup");
          },
        }}
      >
        <strong>{properties.nombre}</strong>
        <br />
        {properties.direccion}
        <br />
        {properties.barrio}, Comuna {properties.comuna}
        {properties.confianza === "estimado" && (
          <>
            <br />
            <em>{language === "es" ? "Ubicación aproximada" : "Approximate location"}</em>
          </>
        )}
      </Popup>
    </Marker>
  ));
}
