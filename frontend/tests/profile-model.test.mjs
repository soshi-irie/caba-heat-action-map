import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { calculateHospitalRates } from "../app/utils/hospitalRate.ts";
import { areaCentroid, haversineMeters, nearestMeters } from "../app/geo.ts";
import {
  buildRadioDistanceSeries,
  formatDistance,
  buildComunaSeries,
  buildProfile,
  buildRadioSeries,
  profiledIndicatorIds,
} from "../app/profileModel.ts";

const load = (name) =>
  JSON.parse(readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8"));

const radioFeatures = load("radios.geojson").features;
const radioIds = radioFeatures.map((f) => f.properties.id);
const hospitals = load("refes-hospitals.geojson");
const shelters = load("cool-spaces.geojson");
const elderly = load("elderly-population.json");
const greenSpace = load("green-spaces.json");
const rates = calculateHospitalRates(hospitals, load("population-2022.json"));
const mapData = {
  elderlyPercentage: elderly,
  surfaceTemperature: load("surface-temperature.json"),
  vegetation: load("vegetation.json"),
  greenSpace,
  hospitalRate: rates.data,
  streetTrees: null,
};
const comunaSeries = buildComunaSeries(mapData, hospitals.features, shelters.features);
const radioFiles = {
  elderlyPercentage: load("elderly-population-radios.json"),
  surfaceTemperature: load("surface-temperature-radios.json"),
  vegetation: load("vegetation-radios.json"),
};
const radioSeries = buildRadioSeries(radioIds, (id) => radioFiles[id]);
const years = { greenSpace: String(greenSpace[0].year) };

const find = (sections, id) =>
  sections.flatMap((s) => s.rows).find((row) => row.id === id);

const comunaProfile = (comuna, language = "es") =>
  buildProfile({ level: "comuna", regionId: String(comuna), comunaId: comuna, series: comunaSeries, years, language });

const radioProfile = (id, language = "es", unreliable = false) =>
  buildProfile({
    level: "radio",
    regionId: id,
    comunaId: Number(radioFeatures.find((f) => f.properties.id === id).properties.comuna),
    series: radioSeries,
    comunaSeries,
    unreliable,
    years,
    language,
  });

test("the profile has the three dimensions in order, each with its indicators", () => {
  const sections = comunaProfile(8);
  assert.deepEqual(sections.map((s) => s.dimension), ["exposure", "sensitivity", "capacity"]);
  assert.deepEqual(sections[0].rows.map((r) => r.id), ["surfaceTemperature"]);
  assert.deepEqual(sections[1].rows.map((r) => r.id), ["elderlyPercentage"]);
  assert.equal(sections[2].rows.length, profiledIndicatorIds().length - 2);
});

test("comuna 8 is the lowest 65+ share of the 15 comunas, which is the favourable side", () => {
  const row = find(comunaProfile(8), "elderlyPercentage");
  assert.equal(row.value, "11,1%");
  assert.equal(row.position, "El más bajo de las 15 comunas");
  assert.equal(row.standing, "más favorable");
  assert.equal(row.percentile, 3);
});

test("english profiles use English labels, units and wording", () => {
  const sections = comunaProfile(2, "en");
  assert.equal(sections[0].label, "Exposure");
  const temperature = find(sections, "surfaceTemperature");
  assert.match(temperature.value, /°C$/);
  assert.equal(find(sections, "elderlyPercentage").position, "Highest of 15 comunas");
  assert.equal(find(sections, "elderlyPercentage").standing, "less favorable");
});

test("comuna capacity counts facilities as whole numbers", () => {
  const hospitals = find(comunaProfile(1), "hospitals");
  assert.match(hospitals.value, /^\d+$/);
  assert.equal(find(comunaProfile(1), "coolSpaces").value.match(/^\d+$/) !== null, true);
});

test("a radio shows its comuna for comparison and a percentile among all radios", () => {
  const row = find(radioProfile("020070101"), "elderlyPercentage");
  assert.equal(row.comunaValue, "14,0%");
  assert.match(row.position, /radios$/);
  assert.ok(row.percentile >= 0 && row.percentile <= 100);
});

test("a radio does not have indicators that exist only at comuna level", () => {
  const sections = radioProfile("020070101");
  for (const id of ["greenSpace", "hospitalRate", "hospitals", "coolSpaces"]) {
    const row = find(sections, id);
    assert.equal(row.value, null, id);
    assert.equal(row.statusText, "No disponible a este nivel", id);
    assert.deepEqual(row.sources, [], id);
  }
  assert.notEqual(find(sections, "vegetation").value, null);
});

test("radio rows carry the figure's own data source, not the comuna's", () => {
  const sources = find(radioProfile("020070101"), "elderlyPercentage").sources;
  assert.equal(sources.length, 1);
  assert.match(sources[0], /^INDEC, Censo 2022/);
});

test("a radio with very few residents is marked unreliable on every row", () => {
  const sections = radioProfile("020281801", "es", true);
  assert.ok(sections.flatMap((s) => s.rows).every((row) => row.unreliable));
  assert.ok(!radioProfile("020070101").flatMap((s) => s.rows).some((row) => row.unreliable));
});

test("comunas have no unreliable rows and comuna rows never carry a comparison value", () => {
  const rows = comunaProfile(5).flatMap((s) => s.rows);
  assert.ok(rows.every((row) => row.unreliable === false));
  assert.ok(rows.every((row) => row.comunaValue === null));
});

test("every available row cites at least one source, with the green-space year filled in", () => {
  const rows = comunaProfile(3).flatMap((s) => s.rows).filter((row) => row.value !== null);
  assert.ok(rows.every((row) => row.sources.length > 0), "a value without a source");
  const green = find(comunaProfile(3), "greenSpace");
  assert.ok(green.sources.some((line) => line.includes(`(${greenSpace[0].year})`) || line.includes(String(greenSpace[0].year))));
});

test("the source line states the licence status plainly", () => {
  const census = find(comunaProfile(4), "elderlyPercentage").sources[0];
  assert.match(census, /Licencia: CC BY-SA 4\.0, no confirmada/);
  const refes = find(comunaProfile(4), "hospitals").sources[0];
  assert.match(refes, /Licencia no verificada/);
});

test("comuna series cover all 15 comunas for every comuna-level indicator", () => {
  for (const [id, series] of Object.entries(comunaSeries)) {
    assert.equal(Object.keys(series).length, 15, id);
  }
});

test("radio series cover every CABA radio for every radio-level indicator", () => {
  assert.equal(radioIds.length, 3820);
  for (const [id, series] of Object.entries(radioSeries)) {
    assert.equal(Object.keys(series).length, 3820, id);
  }
});

test("the profile never adds indicators into one score", () => {
  // The model returns rows and sections only; there is no composite field to misuse.
  const sections = comunaProfile(6);
  assert.ok(sections.every((s) => !("score" in s)));
  assert.ok(sections.flatMap((s) => s.rows).every((row) => !("score" in row)));
});


const shelterPoints = load("cool-spaces.geojson").features.map((f) => f.geometry.coordinates);
const hospitalPoints = hospitals.features.map((f) => f.geometry.coordinates);
const distanceSeries = buildRadioDistanceSeries(
  radioFeatures.map((f) => ({ id: f.properties.id, geometry: f.geometry })),
  shelterPoints,
  hospitalPoints,
);
const radioProfileWithDistances = (id, language = "es") =>
  buildProfile({
    level: "radio",
    regionId: id,
    comunaId: Number(radioFeatures.find((f) => f.properties.id === id).properties.comuna),
    series: radioSeries,
    comunaSeries,
    distanceSeries,
    years,
    language,
  });

test("a radio has straight-line distance rows in adaptive capacity, where higher is worse", () => {
  const capacity = radioProfileWithDistances("020070101").find((s) => s.dimension === "capacity");
  const shelter = capacity.rows.find((row) => row.id === "shelterDistance");
  const hospital = capacity.rows.find((row) => row.id === "hospitalDistance");
  assert.match(shelter.label, /línea recta/);
  assert.match(shelter.value, /^(\d+ m|\d+,\d km)$/);
  assert.ok(hospital.percentile >= 0 && hospital.percentile <= 100);
  assert.equal(shelter.sources.length, 1);
  assert.match(shelter.sources[0], /Red de Refugios|Climate shelter/);
});

test("a radio's distance is the straight line to its nearest shelter, checked by brute force", () => {
  const radio = radioFeatures.find((f) => f.properties.id === "020070101");
  const centre = areaCentroid(radio.geometry);
  const brute = Math.min(...shelterPoints.map((p) => haversineMeters(centre, p)));
  assert.ok(Math.abs(distanceSeries.shelterDistance["020070101"] - brute) < 1e-6);
  assert.ok(Math.abs(nearestMeters(centre, shelterPoints) - brute) < 1e-6);
});

test("every radio has a finite, plausible distance to a shelter and a hospital", () => {
  for (const series of Object.values(distanceSeries)) {
    const values = Object.values(series);
    assert.equal(values.length, 3820);
    assert.ok(values.every((v) => typeof v === "number" && v >= 0 && v < 15_000));
  }
});

test("comuna profiles have no distance rows at all", () => {
  const rows = comunaProfile(7).flatMap((s) => s.rows);
  assert.ok(rows.every((row) => row.id !== "shelterDistance" && row.id !== "hospitalDistance"));
});

test("a radio without distance data shows the distance rows as unavailable", () => {
  const rows = radioProfile("020070101").flatMap((s) => s.rows);
  const shelter = rows.find((row) => row.id === "shelterDistance");
  assert.equal(shelter.statusText, "No disponible a este nivel");
});

test("distances read in metres below a kilometre and kilometres above", () => {
  assert.equal(formatDistance(850.4, "es"), "850 m");
  assert.equal(formatDistance(1234, "es"), "1,2 km");
  assert.equal(formatDistance(1234, "en"), "1.2 km");
});


import { formatCount } from "../app/indicators.ts";
import { indicators } from "../app/indicators.ts";

const comunaCountsFile = load("elderly-population-comunas.json");
const radioCountsFile = Object.fromEntries(
  Object.entries(radioFiles.elderlyPercentage).map(([id, e]) => [id, { elderly: e.elderly, total: e.total }]),
);

test("a comuna's 65+ row shows the share and the count of people, in both languages", () => {
  const counts = Object.fromEntries(Object.entries(comunaCountsFile).map(([c, v]) => [c, v]));
  const build = (language) =>
    buildProfile({ level: "comuna", regionId: "8", comunaId: 8, series: comunaSeries, counts, years, language });
  const es = find(build("es"), "elderlyPercentage");
  assert.equal(es.value, "11,1% · 22.550 de 203.888 personas");
  const en = find(build("en"), "elderlyPercentage");
  assert.equal(en.value, "11.1% · 22,550 of 203,888 people");
});

test("a radio's 65+ row shows its count, and the comparison line shows the comuna's", () => {
  const row = find(
    buildProfile({
      level: "radio",
      regionId: "020070101",
      comunaId: 1,
      series: radioSeries,
      comunaSeries,
      counts: radioCountsFile,
      comunaCounts: comunaCountsFile,
      years,
      language: "es",
    }),
    "elderlyPercentage",
  );
  assert.equal(row.value, "8,2% · 20 de 244 personas");
  assert.equal(row.comunaValue, "14,0% · 30.988 de 221.001 personas");
});

test("the comuna counts reproduce the reference percentages to one decimal", () => {
  const reference = load("elderly-population.json");
  for (const [comuna, { elderly, total }] of Object.entries(comunaCountsFile)) {
    assert.equal(Number((elderly / total * 100).toFixed(1)), reference[comuna], `comuna ${comuna}`);
  }
});

test("the comuna counts add up to the city totals", () => {
  const elderly = Object.values(comunaCountsFile).reduce((sum, c) => sum + c.elderly, 0);
  const total = Object.values(comunaCountsFile).reduce((sum, c) => sum + c.total, 0);
  assert.equal(elderly, 537004);
  assert.equal(total, 3095454);
});

test("the map tooltip shows the share with its count, when counts are loaded", () => {
  const mapWithCounts = { ...mapData, elderlyCounts: comunaCountsFile };
  assert.equal(
    indicators.elderlyPercentage.tooltip(mapWithCounts, "8", "es"),
    "11,1% de 65 años y más (22.550 de 203.888 personas)",
  );
  assert.equal(
    indicators.elderlyPercentage.tooltip({ ...mapData, elderlyCounts: null }, "8", "es"),
    "11,1% de 65 años y más",
  );
});

test("count text uses thousands separators and reads the same in both languages", () => {
  assert.equal(formatCount(22550, 203888, "es"), "22.550 de 203.888 personas");
  assert.equal(formatCount(22550, 203888, "en"), "22,550 of 203,888 people");
});

const accessComunas = load("access-comunas.json");
const accessRadios = load("access-radios.json");
const comunaUnmet = Object.fromEntries(Object.entries(accessComunas).map(([c, v]) => [c, v.unmet]));
const radioUnmet = Object.fromEntries(Object.entries(accessRadios).map(([id, v]) => [id, v.unmet]));
const wideRadioIds = Object.entries(accessRadios).filter(([, v]) => v.wide).map(([id]) => id);

test("a comuna's unmet-need row gives people and their share of the 65+", () => {
  const row = find(
    buildProfile({
      level: "comuna",
      regionId: "8",
      comunaId: 8,
      series: comunaSeries,
      counts: comunaCountsFile,
      access: comunaUnmet,
      years,
      language: "en",
    }),
    "unmetElderly",
  );
  assert.match(row.value, /^[\d,]+ people · \d+\.\d% of those 65\+$/);
  assert.ok(row.percentile !== null);
  assert.equal(row.sources.length, 3);
});

test("unmet people are ranked among comunas by number: the largest count is the highest", () => {
  const top = Object.entries(comunaUnmet).sort((a, b) => b[1] - a[1])[0][0];
  const row = find(
    buildProfile({ level: "comuna", regionId: top, comunaId: Number(top), series: comunaSeries, counts: comunaCountsFile, access: comunaUnmet, years, language: "en" }),
    "unmetElderly",
  );
  assert.equal(row.position, "Highest of 15 comunas");
});

test("a radio's unmet row is marked approximate only when the radio is wider than 1 km", () => {
  const wide = wideRadioIds[0];
  const widthRow = find(
    buildProfile({ level: "radio", regionId: wide, comunaId: Number(radioFeatures.find((f) => f.properties.id === wide).properties.comuna), series: radioSeries, comunaSeries, counts: radioCountsFile, access: radioUnmet, accessApproximate: true, years, language: "es" }),
    "unmetElderly",
  );
  assert.equal(widthRow.approximate, true);
  const narrowRow = find(
    buildProfile({ level: "radio", regionId: "020070101", comunaId: 1, series: radioSeries, comunaSeries, counts: radioCountsFile, access: radioUnmet, accessApproximate: false, years, language: "es" }),
    "unmetElderly",
  );
  assert.equal(narrowRow.approximate, false);
});

test("the city's unmet total matches the per-comuna sums", () => {
  const total = Object.values(accessComunas).reduce((sum, c) => sum + c.unmet, 0);
  assert.ok(Math.abs(total - 109_317) < 5, `total ${total}`);
  for (const [c, v] of Object.entries(accessComunas)) {
    assert.ok(v.unmet >= 0 && v.unmet <= v.elderly, `comuna ${c}`);
  }
});

test("a radio's unmet people never exceed its 65+ count", () => {
  for (const [id, v] of Object.entries(accessRadios)) {
    if (v.unmet === null) continue;
    assert.ok(v.unmet >= 0 && v.unmet <= v.elderly + 0.01, `radio ${id}`);
  }
});
