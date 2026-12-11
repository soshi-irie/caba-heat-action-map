import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  createRegionIndex,
  locate,
  pointInPolygon,
  pointInRing,
} from "../app/regions.ts";

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const radios = load("../public/radios.geojson").features;
const comunas = load("../public/comunas.json").features;
const fixture = load("./fixtures/region-lookup.json").points;

const radioIndex = createRegionIndex(
  radios.map((f) => ({ key: f.properties.id, geometry: f.geometry })),
);
const comunaIndex = createRegionIndex(
  comunas.map((f) => ({ key: Number(f.properties.comuna), geometry: f.geometry })),
);

const square = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];

test("a ring contains inside points, not outside ones, and handles concave shapes", () => {
  const ring = square(0, 0, 10, 10);
  assert.equal(pointInRing(5, 5, ring), true);
  assert.equal(pointInRing(15, 5, ring), false);
  assert.equal(pointInRing(5, -1, ring), false);
  // An L shape: the notch is outside.
  const ell = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10], [0, 0]];
  assert.equal(pointInRing(2, 8, ell), true);
  assert.equal(pointInRing(8, 2, ell), true);
  assert.equal(pointInRing(8, 8, ell), false);
});

test("a hole is outside the polygon, the rest of it is inside", () => {
  const rings = [square(0, 0, 10, 10), square(4, 4, 6, 6)];
  assert.equal(pointInPolygon(5, 5, rings), false);
  assert.equal(pointInPolygon(2, 2, rings), true);
  assert.equal(pointInPolygon(5, 5, [rings[0]]), true);
  assert.equal(pointInPolygon(5, 5, []), false);
});

test("a multipolygon region matches any of its parts, and nothing between them", () => {
  const index = createRegionIndex([
    { key: "islands", geometry: { type: "MultiPolygon", coordinates: [[square(0, 0, 1, 1)], [square(5, 5, 6, 6)]] } },
  ]);
  assert.equal(locate(index, 0.5, 0.5), "islands");
  assert.equal(locate(index, 5.5, 5.5), "islands");
  assert.equal(locate(index, 3, 3), null);
});

test("a point on a shared edge resolves to one region, consistently", () => {
  const index = createRegionIndex([
    { key: "left", geometry: { type: "Polygon", coordinates: [square(0, 0, 1, 1)] } },
    { key: "right", geometry: { type: "Polygon", coordinates: [square(1, 0, 2, 1)] } },
  ]);
  const first = locate(index, 1, 0.5);
  assert.ok(first === "left" || first === "right");
  for (let i = 0; i < 5; i++) assert.equal(locate(index, 1, 0.5), first);
});

test("every comuna and every radio has at least one polygon", () => {
  assert.equal(new Set(comunaIndex.polygons.map((p) => p.key)).size, 15);
  assert.equal(new Set(radioIndex.polygons.map((p) => p.key)).size, 3820);
});

/** A point surely inside a polygon: the middle of the widest stretch of a mid-height scan line. */
function interiorPoint(rings) {
  const ys = rings[0].map(([, y]) => y);
  const lat = (Math.min(...ys) + Math.max(...ys)) / 2;
  const xs = [];
  const ring = rings[0];
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat) xs.push(((xj - xi) * (lat - yi)) / (yj - yi) + xi);
  }
  xs.sort((a, b) => a - b);
  let best = [0, 0];
  for (let k = 0; k + 1 < xs.length; k += 2) {
    if (xs[k + 1] - xs[k] > best[1] - best[0]) best = [xs[k], xs[k + 1]];
  }
  return [(best[0] + best[1]) / 2, lat];
}

test("an interior point of each radio is found in that radio", () => {
  const wrong = [];
  for (const feature of radios) {
    const [lng, lat] = interiorPoint(feature.geometry.coordinates);
    if (locate(radioIndex, lng, lat) !== feature.properties.id) wrong.push(feature.properties.id);
  }
  assert.deepEqual(wrong, []);
});

test("a radio with a hole does not claim the radio nested inside it", () => {
  const withHoles = radios.filter((f) => f.geometry.coordinates.length > 1);
  assert.ok(withHoles.length > 0, "the data has radios with holes");
  for (const feature of withHoles) {
    const [, ...holes] = feature.geometry.coordinates;
    for (const hole of holes) {
      const [lng, lat] = interiorPoint([hole]);
      const found = locate(radioIndex, lng, lat);
      assert.ok(found, `${feature.properties.id}: the hole is filled by another radio`);
      assert.notEqual(found, feature.properties.id);
    }
  }
});

test("an interior point of each radio lies in the comuna the radio is assigned to", () => {
  const wrong = [];
  for (const feature of radios) {
    const [lng, lat] = interiorPoint(feature.geometry.coordinates);
    if (locate(comunaIndex, lng, lat) !== feature.properties.comuna) wrong.push(feature.properties.id);
  }
  assert.deepEqual(wrong, []);
});

test("radio lookup agrees with Shapely on every reference point", () => {
  assert.ok(fixture.length >= 1000);
  const disagreements = fixture.filter((p) => locate(radioIndex, p.lng, p.lat) !== p.radio);
  assert.deepEqual(disagreements, []);
});

test("comuna lookup agrees with Shapely on every reference point", () => {
  const disagreements = fixture.filter((p) => locate(comunaIndex, p.lng, p.lat) !== p.comuna);
  assert.deepEqual(disagreements, []);
});

test("the reference points cover the cases that matter", () => {
  assert.ok(fixture.some((p) => p.comuna === null), "points outside the city");
  assert.ok(fixture.some((p) => p.comuna !== null && p.radio === null), "points in a comuna but in no radio");
  assert.equal(new Set(fixture.map((p) => p.comuna).filter(Boolean)).size, 15, "a point in every comuna");
});

test("well-known places resolve to the right comuna", () => {
  const places = {
    Obelisco: [-58.3816, -34.6037, 1],
    "La Bombonera": [-58.3647, -34.6356, 4],
    "Estadio Monumental": [-58.4494, -34.5453, 13],
    "Plaza Italia": [-58.4207, -34.5806, 14],
  };
  for (const [name, [lng, lat, comuna]] of Object.entries(places)) {
    assert.equal(locate(comunaIndex, lng, lat), comuna, name);
    const radio = locate(radioIndex, lng, lat);
    assert.ok(radio, `${name} is in a radio`);
    assert.equal(radios.find((f) => f.properties.id === radio).properties.comuna, comuna, name);
  }
  assert.equal(locate(comunaIndex, -58.2, -34.6), null, "open river water");
});

test("a lookup stays fast across all 3,820 radios", () => {
  const start = performance.now();
  for (let i = 0; i < 1000; i++) {
    const p = fixture[i % fixture.length];
    locate(radioIndex, p.lng, p.lat);
  }
  const perLookup = (performance.now() - start) / 1000;
  assert.ok(perLookup < 2, `${perLookup.toFixed(3)} ms per lookup`);
});
