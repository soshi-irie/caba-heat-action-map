/**
 * Which region contains a map coordinate? Point-in-polygon over comuna or
 * census-radio boundaries, so a click can be resolved no matter which layer is
 * drawn on top.
 *
 * Coordinates are GeoJSON order: [longitude, latitude]. Pure functions with no
 * runtime imports, so the tests load this file directly with Node.
 */

export type Position = [number, number];
/** A polygon: the outer ring first, then any holes. */
export type PolygonRings = Position[][];
export type AreaGeometry =
  | { type: "Polygon"; coordinates: PolygonRings }
  | { type: "MultiPolygon"; coordinates: PolygonRings[] };

type IndexedPolygon<Key> = {
  key: Key;
  rings: PolygonRings;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
};

export type RegionIndex<Key> = { polygons: IndexedPolygon<Key>[] };

/**
 * Even-odd ray cast. Points exactly on an edge may fall on either side, but
 * always the same one, which is all a lookup between touching regions needs.
 */
export function pointInRing(lng: number, lat: number, ring: readonly Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Inside the outer ring and outside every hole. */
export function pointInPolygon(lng: number, lat: number, rings: PolygonRings): boolean {
  if (rings.length === 0 || !pointInRing(lng, lat, rings[0])) return false;
  for (let hole = 1; hole < rings.length; hole++) {
    if (pointInRing(lng, lat, rings[hole])) return false;
  }
  return true;
}

export function createRegionIndex<Key>(
  regions: readonly { key: Key; geometry: AreaGeometry }[],
): RegionIndex<Key> {
  const polygons: IndexedPolygon<Key>[] = [];
  for (const { key, geometry } of regions) {
    const parts = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    for (const rings of parts) {
      if (rings.length === 0) continue;
      let minLng = Infinity;
      let minLat = Infinity;
      let maxLng = -Infinity;
      let maxLat = -Infinity;
      for (const [lng, lat] of rings[0]) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
      polygons.push({ key, rings, minLng, minLat, maxLng, maxLat });
    }
  }
  return { polygons };
}

/** The key of the region containing the point, or null when none does. */
export function locate<Key>(index: RegionIndex<Key>, lng: number, lat: number): Key | null {
  for (const polygon of index.polygons) {
    if (lng < polygon.minLng || lng > polygon.maxLng) continue;
    if (lat < polygon.minLat || lat > polygon.maxLat) continue;
    if (pointInPolygon(lng, lat, polygon.rings)) return polygon.key;
  }
  return null;
}
