import { GeoJSON, Pane } from "react-leaflet";
import type { DatasetsResult } from "../hooks/useMapDatasets";
import type { StreetTreeGrid } from "../types/map";
import { getStreetTreeStyle } from "../utils/streetTreeGrid";

export default function MapTrees({
  datasets,
  selected,
}: {
  datasets: DatasetsResult;
  selected: boolean;
}) {
  const grid = datasets.streetTrees.data as StreetTreeGrid | null;
  if (!selected || !grid) return null;

  return (
    <Pane name="streetTrees" style={{ zIndex: 450 }}>
      <GeoJSON
        data={grid}
        style={(feature) =>
          getStreetTreeStyle(feature?.properties?.tree_count ?? null)
        }
        onEachFeature={(feature, layer) => {
          const content = document.createElement("span");
          const treeCount = feature.properties?.tree_count ?? null;
          content.textContent =
            treeCount == null
              ? `Sin datos`
              : `${treeCount.toLocaleString("es-AR")}`;
          layer.bindTooltip(content);
        }}
      />
    </Pane>
  );
}
