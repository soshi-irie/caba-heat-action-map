import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { calculateHospitalRates } from "../app/utils/hospitalRate";

const population = Object.fromEntries(
  Array.from({ length: 15 }, (_, index) => [String(index + 1), 200000]),
);

test("counts facilities by comuna and calculates rates including zero", () => {
  const result = calculateHospitalRates(
    {
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: { comuna: 1 } },
        { type: "Feature", properties: { comuna: 1 } },
      ],
    },
    population,
  );
  assert.equal(result.error, null);
  assert.deepEqual(result.data?.["1"], {
    count: 2,
    population: 200000,
    per100000: 1,
  });
  assert.equal(result.data?.["8"].per100000, 0);
});

test("invalid inputs are reported rather than silently omitted", () => {
  assert.ok(calculateHospitalRates({ type: "FeatureCollection" }, population).error);
  assert.ok(calculateHospitalRates(
    { type: "FeatureCollection", features: [{ type: "Feature", properties: { comuna: 16 } }] },
    population,
  ).error);
  assert.ok(calculateHospitalRates(
    { type: "FeatureCollection", features: [] },
    { ...population, "1": 0 },
  ).error);
});

test("the provided files produce rates for all mapped records", () => {
  const hospitals: unknown = JSON.parse(readFileSync("public/refes-hospitals.geojson", "utf8"));
  const totals: unknown = JSON.parse(readFileSync("public/population-2022.json", "utf8"));
  const result = calculateHospitalRates(hospitals, totals);
  assert.equal(result.error, null);
  assert.equal(Object.values(result.data ?? {}).reduce((sum, rate) => sum + rate.count, 0), 163);
  assert.equal(result.data?.["8"].count, 0);
  assert.equal(result.data?.["2"].population, 161645);
  assert.equal(result.data?.["2"].count, 19);
});
