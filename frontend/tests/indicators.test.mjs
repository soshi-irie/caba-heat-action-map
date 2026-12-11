import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  colorIndicatorIds,
  getScale,
  indicators,
  isRadioLayer,
  scaleOpacity,
} from "../app/indicators.ts";

const load = (name) =>
  JSON.parse(readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8"));
const numbers = (values) => values.filter((v) => typeof v === "number");

function hospitalRates() {
  const population = load("population-2022.json");
  const counts = {};
  for (const { properties } of load("refes-hospitals.geojson").features) {
    counts[properties.comuna] = (counts[properties.comuna] ?? 0) + 1;
  }
  return Object.entries(population).map(([id, total]) => ((counts[id] ?? 0) / total) * 1e5);
}

// What each display scale is checked against: the values actually shown.
const comunaValues = {
  elderlyPercentage: () => Object.values(load("elderly-population.json")),
  surfaceTemperature: () =>
    Object.values(load("surface-temperature.json").comunas).map((c) => c.surface_temperature_c.mean),
  vegetation: () => Object.values(load("vegetation.json").comunas).map((c) => c.ndvi.mean),
  greenSpace: () => load("green-spaces.json").map((r) => r.green_space_hectares_per_1000_inhabitants),
  hospitalRate: hospitalRates,
  unmetAccess: () => Object.values(load("access-comunas.json")).map((c) => c.unmet),
  streetTrees: () => Object.values(load("street-trees-comunas.json")).map((c) => c.per_ha),
};
const radioValues = {
  elderlyPercentage: () =>
    Object.values(load("elderly-population-radios.json"))
      .filter((r) => !r.small_population)
      .map((r) => r.percentage),
  surfaceTemperature: () => Object.values(load("surface-temperature-radios.json")).map((r) => r.mean),
  vegetation: () => Object.values(load("vegetation-radios.json")).map((r) => r.mean),
  unmetAccess: () => Object.values(load("access-radios.json")).map((r) => r.unmet),
  streetTrees: () => Object.values(load("street-trees-radios.json")).filter(Boolean).map((r) => r.per_ha),
};

function percentile(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

/** A scale is usable when most of the data spans a good part of it and little is capped. */
function checkScale(name, scale, values) {
  const sorted = numbers(values).sort((a, b) => a - b);
  const width = scale.max - scale.min;
  const low = Math.max(percentile(sorted, 0.05), scale.min);
  const high = Math.min(percentile(sorted, 0.95), scale.max);
  const used = (high - low) / width;
  const capped = sorted.filter((v) => v < scale.min || v > scale.max).length / sorted.length;
  assert.ok(used >= 0.25, `${name}: the central 90% of values uses only ${(used * 100).toFixed(0)}% of the scale`);
  assert.ok(capped <= 0.15, `${name}: ${(capped * 100).toFixed(0)}% of values fall outside the scale`);
}

test("every comuna scale fits the comuna data it shades", () => {
  for (const [id, values] of Object.entries(comunaValues)) {
    checkScale(`${id} (comunas)`, getScale(id, false), values());
  }
});

test("every per-radio scale fits the radio data it shades", () => {
  for (const [id, values] of Object.entries(radioValues)) {
    checkScale(`${id} (radios)`, getScale(id, true), values());
  }
});

test("every fill indicator has comuna data above and a radio variant only where declared", () => {
  assert.deepEqual(colorIndicatorIds.sort(), Object.keys(comunaValues).sort());
  assert.deepEqual(
    colorIndicatorIds.filter(isRadioLayer).sort(),
    Object.keys(radioValues).sort(),
  );
});

test("opacity is linear, clamped, and honours a custom range", () => {
  const scale = { color: "#000", min: 10, max: 20 };
  assert.equal(scaleOpacity(scale, 5), 0);
  assert.equal(scaleOpacity(scale, 15), 0.5);
  assert.equal(scaleOpacity(scale, 99), 1);
});

import {
  dimensions,
  getIndicator,
  getRadioSpec,
  sourceIds,
  sources,
} from "../app/indicators.ts";

const indicatorIds = Object.keys(indicators);

test("every indicator and radio variant cites sources that exist", () => {
  for (const id of indicatorIds) {
    const indicator = getIndicator(id);
    assert.ok(indicator.sources.length > 0, `${id} has no source`);
    for (const source of indicator.sources) assert.ok(sources[source], `${id}: unknown source ${source}`);
  }
  for (const id of colorIndicatorIds.filter(isRadioLayer)) {
    const radio = getRadioSpec(id);
    assert.ok(radio.sources.length > 0, `${id} radio variant has no source`);
    for (const source of radio.sources) assert.ok(sources[source], `${id}: unknown radio source ${source}`);
  }
});

test("every indicator is profiled with a known dimension, except the explicit exclusions", () => {
  // Unprofiled: the street-tree grid has no per-region value, and unmet need has its own profile row.
  const notProfiled = ["streetTrees", "unmetAccess"];
  const known = dimensions.map((d) => d.id);
  for (const id of indicatorIds) {
    const { profile } = getIndicator(id);
    if (notProfiled.includes(id)) {
      assert.equal(profile, undefined, `${id} is expected to be unprofiled`);
      continue;
    }
    assert.ok(profile, `${id} has no profile metadata`);
    assert.ok(known.includes(profile.dimension), `${id}: unknown dimension`);
    assert.ok(["higher-worse", "higher-better"].includes(profile.direction), `${id}: unknown direction`);
  }
});

test("vulnerability directions follow the agreed classification", () => {
  const expected = {
    surfaceTemperature: ["exposure", "higher-worse"],
    elderlyPercentage: ["sensitivity", "higher-worse"],
    vegetation: ["capacity", "higher-better"],
    greenSpace: ["capacity", "higher-better"],
    hospitalRate: ["capacity", "higher-better"],
  };
  for (const [id, [dimension, direction]] of Object.entries(expected)) {
    assert.deepEqual(getIndicator(id).profile, { dimension, direction }, id);
  }
});

test("every source is attributable in both languages with the same links", () => {
  const linksOf = (source, language) =>
    source.citation.filter((part) => "href" in part).map((part) => part.href);
  for (const id of sourceIds) {
    const source = sources[id];
    assert.ok(["confirmed", "assumed", "unverified", "unspecified"].includes(source.license.status), id);
    for (const language of ["es", "en"]) {
      const text = source.citation
        .map((part) => ("href" in part ? part.label[language] : "year" in part ? "" : part[language]))
        .join("")
        .trim();
      assert.ok(text.length > 10, `${id}: empty ${language} citation`);
    }
    assert.deepEqual(linksOf(source, "es"), linksOf(source, "en"));
    if (source.caveat) assert.ok(source.caveat.es && source.caveat.en, `${id}: caveat missing a language`);
    if (source.license.status === "confirmed") assert.ok(source.license.name, `${id}: confirmed licence needs a name`);
  }
});
