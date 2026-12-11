import type { HospitalRateData } from "../types/map";
import type { Language } from "../language";

export function calculateHospitalRates(
  hospitals: unknown,
  population: unknown,
  language: Language = "es",
): { data: HospitalRateData; error: null } | { data: null; error: string } {
  if (
    typeof hospitals !== "object" ||
    hospitals === null ||
    !("type" in hospitals) ||
    hospitals.type !== "FeatureCollection" ||
    !("features" in hospitals) ||
    !Array.isArray(hospitals.features)
  ) {
    return { data: null, error: language === "es" ? "La colección de establecimientos de salud no es válida." : "The healthcare facility collection is invalid." };
  }
  if (typeof population !== "object" || population === null || Array.isArray(population)) {
    return { data: null, error: language === "es" ? "Los datos de población no son válidos." : "The population data is invalid." };
  }

  const rates: HospitalRateData = {};
  for (let comuna = 1; comuna <= 15; comuna++) {
    const id = String(comuna);
    const total = Reflect.get(population, id);
    if (typeof total !== "number" || !Number.isSafeInteger(total) || total <= 0) {
      return { data: null, error: language === "es" ? `La población de la comuna ${id} no es válida.` : `The population of comuna ${id} is invalid.` };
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
      return { data: null, error: language === "es" ? `La comuna del registro ${index + 1} de establecimientos de salud no es válida.` : `The comuna of healthcare facility record ${index + 1} is invalid.` };
    }
    rates[String(comuna)].count++;
  }
  for (const rate of Object.values(rates)) {
    rate.per100000 = (rate.count / rate.population) * 100000;
  }
  return { data: rates, error: null };
}
