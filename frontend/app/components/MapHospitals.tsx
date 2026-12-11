import { divIcon } from "leaflet";
import { Marker, Popup } from "react-leaflet";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import type { HospitalData } from "../types/map";
import { useLanguage } from "../language";

const hospitalIcon = divIcon({
  className: "hospital-marker",
  iconSize: [10, 10],
  iconAnchor: [5, 5],
  popupAnchor: [0, -5],
});

export default function MapHospitals({
  datasets,
  selected,
}: {
  datasets: DatasetsResult;
  selected: boolean;
}) {
  const { language } = useLanguage();
  const hospitals = datasets.hospitals.data as HospitalData | null;
  if (!selected || !hospitals) return null;

  return hospitals.features.map(({ properties, geometry }) => (
    <Marker
      key={`${properties.id}-${language}`}
      position={[geometry.coordinates[1], geometry.coordinates[0]]}
      icon={hospitalIcon}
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
        {properties.tipo}
        <br />
        {properties.dirreccion}
        <br />
        Comuna {properties.comuna}
      </Popup>
    </Marker>
  ));
}
