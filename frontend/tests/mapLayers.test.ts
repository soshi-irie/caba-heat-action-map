import assert from "node:assert/strict";
import { test } from "node:test";
import type { MapData } from "../app/types/map";
import { getComunaStyle } from "../app/utils/comunaStyles";
import { getStreetTreeStyle } from "../app/utils/streetTreeGrid";
import { formatStreetTreeTooltip, tooltipFormatters } from "../app/utils/tooltipFormatters";

const mapData: MapData = {
  elderlyPercentage: null,
  surfaceTemperature: null,
  vegetation: null,
  greenSpace: [
    { comuna: 1, year: 2018, green_space_hectares_per_1000_inhabitants: 1.852 },
  ],
  hospitalRate: null,
  streetTrees: null,
};

test("green-space tooltip and style use the matching comuna", () => {
  const formatter = tooltipFormatters.find((item) => item.key === "greenSpace");
  assert.ok(formatter);
  assert.equal(
    formatter.format(mapData.greenSpace, "1"),
    "Espacios verdes: 1,852 ha por cada 1.000 habitantes (2018)",
  );
  assert.equal(formatter.format(mapData.greenSpace, "2"), "Espacios verdes: sin datos");
  const feature: GeoJSON.Feature = {
    type: "Feature",
    geometry: { type: "Point", coordinates: [0, 0] },
    properties: { comuna: 1 },
  };
  assert.equal(getComunaStyle(feature, mapData, "greenSpace").fillColor, "#007c83");
  feature.properties = { comuna: 2 };
  assert.equal(getComunaStyle(feature, mapData, "greenSpace").fillColor, "#e4e4e7");
});

test("street-tree count and missing data have distinct tooltip and style", () => {
  assert.equal(formatStreetTreeTooltip(0, "2017-2018"), "Street trees: 0 records in this 1 km square (2017-2018)");
  assert.equal(formatStreetTreeTooltip(null, "2017-2018"), "Street trees: no data (2017-2018)");
  assert.equal(getStreetTreeStyle(null).fillColor, "#e4e4e7");
  assert.equal(getStreetTreeStyle(0).fillOpacity, 0.08);
  assert.equal(getStreetTreeStyle(7000).fillOpacity, 0.6);
});
