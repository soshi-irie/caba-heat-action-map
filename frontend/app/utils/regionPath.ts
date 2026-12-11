/** A comuna (by number) or a census radio (by its 11-digit code). */
export type RegionRef = { kind: "comuna"; id: number } | { kind: "radio"; id: string };

/** Language of a profile page, from its `lang` query parameter (Spanish by default). */
export function languageParam(value: string | string[] | undefined): "es" | "en" {
  return value === "en" ? "en" : "es";
}

/**
 * Address of a region's profile page. Radio codes are kept as strings so their
 * leading zeros survive.
 */
export function regionPath(region: RegionRef): string {
  return region.kind === "comuna"
    ? `/region/comuna/${region.id}`
    : `/region/radio/${region.id}`;
}
