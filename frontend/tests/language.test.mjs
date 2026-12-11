import assert from "node:assert/strict";
import test from "node:test";
import { indicators } from "../app/indicators.ts";
import { calculateHospitalRates } from "../app/utils/hospitalRate.ts";

test("tooltip text and numbers follow the selected language", () => {
  const { tooltip } = indicators.hospitalRate;
  const mapData = {
    hospitalRate: { "1": { count: 2, population: 123456, per100000: 1.62 } },
  };
  assert.match(tooltip(mapData, "1", "es"), /1,62.*123\.456/);
  assert.match(tooltip(mapData, "1", "en"), /1\.62.*123,456/);
  assert.match(tooltip({ hospitalRate: null }, "1", "en"), /no data/);
});

test("invalid hospital-rate input is reported in the selected language", () => {
  assert.match(calculateHospitalRates(null, null, "es").error, /no es válida/);
  assert.match(calculateHospitalRates(null, null, "en").error, /invalid/);
});
