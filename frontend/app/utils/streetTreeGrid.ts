import type { PathOptions } from "leaflet";

export const streetTreeScale = {
  color: "#6d28d9",
  min: 0,
  max: 3500,
};

export function getStreetTreeStyle(count: number | null): PathOptions {
  if (count == null) {
    return {
      color: "#71717a",
      weight: 0.5,
      fillColor: "#e4e4e7",
      fillOpacity: 0.5,
    };
  }
  return {
    color: streetTreeScale.color,
    weight: 0.5,
    fillColor: streetTreeScale.color,
    fillOpacity:
      0.08 + 0.52 * Math.min(Math.max(count / streetTreeScale.max, 0), 1),
  };
}

