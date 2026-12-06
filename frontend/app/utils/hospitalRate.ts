import type { HospitalRateData } from "../types/map";

export const hospitalRateScale = { color: "#b45309", min: 0, max: 13 };

export function calculateHospitalRates(
  hospitals: unknown,
  population: unknown,
): { data: HospitalRateData; error: null } | { data: null; error: string } {
  if (
    typeof hospitals !== "object" ||
    hospitals === null ||
    !("type" in hospitals) ||
    hospitals.type !== "FeatureCollection" ||
    !("features" in hospitals) ||
    !Array.isArray(hospitals.features)
  ) {
    return { data: null, error: "La colección de establecimientos de salud no es válida." };
  }
  if (typeof population !== "object" || population === null || Array.isArray(population)) {
    return { data: null, error: "Los datos de población no son válidos." };
  }

  const rates: HospitalRateData = {};
  for (let comuna = 1; comuna <= 15; comuna++) {
    const id = String(comuna);
    const total = Reflect.get(population, id);
    if (typeof total !== "number" || !Number.isSafeInteger(total) || total <= 0) {
      return { data: null, error: `La población de la comuna ${id} no es válida.` };
    }
    rates[id] = { count: 0, population: total, per100000: 0 };
  }
  for (const [index, feature] of hospitals.features.entries()) {
    const comuna = feature?.properties?.comuna;
    if (
      feature?.type !== "Feature" ||
      typeof comuna !== "number" ||
      !Number.isInteger(comuna) ||
      comuna < 1 ||
      comuna > 15
    ) {
      return { data: null, error: `La comuna del registro ${index + 1} de establecimientos de salud no es válida.` };
    }
    rates[String(comuna)].count++;
  }
  for (const rate of Object.values(rates)) {
    rate.per100000 = (rate.count / rate.population) * 100000;
  }
  return { data: rates, error: null };
}
