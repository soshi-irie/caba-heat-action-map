import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { adverseRanks, findComunas, findingSources, TERCILE_SIZE } from "../app/findings.ts";

const load = (name) => JSON.parse(readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8"));
const comunaValues = {
  elderlyPercentage: load("elderly-population.json"),
  surfaceTemperature: Object.fromEntries(
    Object.entries(load("surface-temperature.json").comunas).map(([c, v]) => [c, v.surface_temperature_c.mean]),
  ),
  vegetation: Object.fromEntries(
    Object.entries(load("vegetation.json").comunas).map(([c, v]) => [c, v.ndvi.mean]),
  ),
};

const ids = (list) => list.map((f) => f.comuna);

test("on the real comuna data, no comuna meets all three conditions", () => {
  assert.deepEqual(ids(findComunas(comunaValues).strict), []);
});

test("on the real comuna data, the two-of-three rule flags comunas 2, 7 and 10", () => {
  const found = findComunas(comunaValues).twoOfThree;
  assert.deepEqual(ids(found), [2, 7, 10]);
  assert.ok(found.every((f) => f.count === 2));
  const two = found.find((f) => f.comuna === 2);
  assert.deepEqual(two.results.filter((r) => r.met).map((r) => r.criterion).sort(), ["elderlyPercentage", "vegetation"]);
});

test("every comuna gets a result for every criterion, with its rank", () => {
  const { all } = findComunas(comunaValues);
  assert.equal(all.length, 15);
  for (const finding of all) {
    assert.equal(finding.results.length, 3);
    assert.ok(finding.results.every((r) => r.rank >= 1 && r.rank <= 15));
  }
});

test("the adverse tercile is five comunas for a high-is-adverse criterion", () => {
  const values = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [String(i + 1), i + 1]));
  const ranks = adverseRanks(values, "high");
  assert.equal(ranks["15"], 1);
  assert.equal(ranks["1"], 15);
  assert.equal(Object.values(ranks).filter((r) => r <= TERCILE_SIZE).length, 5);
});

test("for a low-is-adverse criterion the direction flips", () => {
  const values = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [String(i + 1), i + 1]));
  const ranks = adverseRanks(values, "low");
  assert.equal(ranks["1"], 1);
  assert.equal(ranks["15"], 15);
});

test("ties share a rank, and a tie at the cut-off can enlarge the tercile", () => {
  const values = { 1: 10, 2: 10, 3: 10, 4: 1, 5: 1 };
  const ranks = adverseRanks(values, "high");
  assert.equal(ranks["1"], 1);
  assert.equal(ranks["2"], 1);
  assert.equal(ranks["3"], 1);
  assert.equal(ranks["4"], 4);
});

test("a missing value is never counted as meeting a condition", () => {
  const values = {
    elderlyPercentage: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [String(i + 1), i === 0 ? null : 10 + i])),
  };
  const { all } = findComunas(values);
  const first = all.find((f) => f.comuna === 1);
  assert.equal(first.results[0].met, false);
  assert.equal(first.results[0].rank, null);
});

test("the strict list is a subset of the two-of-three list, which is ordered by count", () => {
  const { strict, twoOfThree } = findComunas({
    elderlyPercentage: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [String(i + 1), i + 1])),
    surfaceTemperature: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [String(i + 1), i + 1])),
    vegetation: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [String(i + 1), 15 - i])),
  });
  // All three conditions hold for comunas 11–15; equal counts are listed by comuna number.
  assert.deepEqual(ids(strict), [11, 12, 13, 14, 15]);
  assert.ok(strict.every((f) => twoOfThree.some((g) => g.comuna === f.comuna)));
  const counts = twoOfThree.map((f) => f.count);
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
});

test("findings cite the sources of the three conditions only", () => {
  assert.deepEqual(findingSources(), ["landsat", "censusAge65"]);
});
