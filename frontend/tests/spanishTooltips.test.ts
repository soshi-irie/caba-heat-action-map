import assert from "node:assert/strict";
import { test } from "node:test";
import { tooltipFormatters } from "../app/utils/tooltipFormatters";

test("comuna tooltips use Argentine Spanish and number formatting", () => {
  const format = (key: string, data: unknown) => {
    const formatter = tooltipFormatters.find((item) => item.key === key);
    assert.ok(formatter);
    return formatter.format(data, "1");
  };

  assert.equal(format("elderlyPercentage", { "1": 14.5 }), "14,5% de 65 años y más");
  assert.equal(
    format("surfaceTemperature", { comunas: { "1": { surface_temperature_c: { mean: 28.5, coverage: 0.9 } } } }),
    "Temperatura de la superficie: 28,5 °C (90% de cobertura)",
  );
  assert.equal(
    format("vegetation", { comunas: { "1": { ndvi: { mean: 0.3, coverage: 0.5 } } } }),
    "NDVI: 0,30 (50% de cobertura)",
  );
  assert.equal(
    format("hospitalRate", { "1": { count: 19, population: 161645, per100000: 11.75 } }),
    "Establecimientos con internación mapeados: 11,75 por cada 100.000 habitantes (19 establecimientos; población de 2022: 161.645)",
  );
  assert.equal(format("greenSpace", null), "Espacios verdes: sin datos");
});
