/**
 * Geometry helpers for the profile pages: a region's centre and the straight-line
 * distance between two coordinates. Pure, no runtime imports.
 *
 * Coordinates are [longitude, latitude] in degrees, as in GeoJSON.
 */

export type LngLat = [number, number];

const EARTH_RADIUS_METERS = 6_371_008.8;

/** Great-circle distance in metres between two coordinates. */
export function haversineMeters(a: LngLat, b: LngLat): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b[1] - a[1]);
  const dLng = toRadians(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a[1])) * Math.cos(toRadians(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distance from a point to the nearest of `points`; null when there are none. */
export function nearestMeters(point: LngLat, points: readonly LngLat[]): number | null {
  let best: number | null = null;
  for (const other of points) {
    const distance = haversineMeters(point, other);
    if (best === null || distance < best) best = distance;
  }
  return best;
}

type PolygonCoordinates = LngLat[][];
export type AreaGeometry =
  | { type: "Polygon"; coordinates: PolygonCoordinates }
  | { type: "MultiPolygon"; coordinates: PolygonCoordinates[] };

/** Signed area and centroid of one ring, using the shoelace formula. */
function ringCentroid(ring: readonly LngLat[]): { area: number; x: number; y: number } {
  let area = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % ring.length];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    x += (x0 + x1) * cross;
    y += (y0 + y1) * cross;
  }
  area /= 2;
  if (area === 0) return { area: 0, x: ring[0][0], y: ring[0][1] };
  return { area, x: x / (6 * area), y: y / (6 * area) };
}

/**
 * Area-weighted centre of a polygon or multipolygon. Holes count negatively, so
 * the centre of a ring-shaped region sits in its body rather than in the hole.
 * Null for an empty geometry.
 */
export function areaCentroid(geometry: AreaGeometry): LngLat | null {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let weight = 0;
  let x = 0;
  let y = 0;
  for (const rings of polygons) {
    rings.forEach((ring, index) => {
      const part = ringCentroid(ring);
      const sign = index === 0 ? 1 : -1;
      const w = Math.abs(part.area) * sign;
      weight += w;
      x += part.x * w;
      y += part.y * w;
    });
  }
  return weight === 0 ? null : [x / weight, y / weight];
}
