import assert from "node:assert/strict";
import test from "node:test";
import { areaCentroid, haversineMeters, nearestMeters } from "../app/geo.ts";

const square = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];

test("one degree of latitude is about 111.2 km", () => {
  const metres = haversineMeters([-58.4, -34.6], [-58.4, -33.6]);
  assert.ok(Math.abs(metres - 111_195) / 111_195 < 0.005, `${metres} m`);
});

test("distance is zero to itself and symmetric", () => {
  const a = [-58.38, -34.6];
  const b = [-58.45, -34.55];
  assert.equal(haversineMeters(a, a), 0);
  assert.ok(Math.abs(haversineMeters(a, b) - haversineMeters(b, a)) < 1e-6);
});

test("nearest picks the closest point, and null when there are none", () => {
  const origin = [-58.4, -34.6];
  const points = [[-58.4, -34.7], [-58.4, -34.61], [-58.2, -34.6]];
  assert.equal(nearestMeters(origin, points), haversineMeters(origin, [-58.4, -34.61]));
  assert.equal(nearestMeters(origin, []), null);
});

test("the centre of a square is its middle", () => {
  assert.deepEqual(areaCentroid({ type: "Polygon", coordinates: [square(0, 0, 2, 4)] }), [1, 2]);
});

test("a hole pulls the centre away from the hole", () => {
  // A square with a hole in its left half: the centre moves right of the middle.
  const ring = { type: "Polygon", coordinates: [square(0, 0, 4, 4), square(0, 1, 1, 3)] };
  const [x] = areaCentroid(ring);
  assert.ok(x > 2, `centre at ${x}`);
  assert.ok(Math.abs(areaCentroid(ring)[1] - 2) < 1e-9);
});

test("a multipolygon's centre is the area-weighted mean of its parts", () => {
  const geometry = {
    type: "MultiPolygon",
    coordinates: [[square(0, 0, 1, 1)], [square(10, 0, 13, 1)]],
  };
  // Areas 1 and 3: the centre sits at (1·0.5 + 3·11.5)/4 = 8.75.
  assert.deepEqual(areaCentroid(geometry), [8.75, 0.5]);
});

test("an empty geometry has no centre", () => {
  assert.equal(areaCentroid({ type: "MultiPolygon", coordinates: [] }), null);
});
