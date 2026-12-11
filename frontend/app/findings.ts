/**
 * Findings engine v1 (comunas): flags comunas where several adverse conditions
 * coincide. Rule-based and descriptive: no index, no weights, no causal claim.
 *
 * A condition is met when the comuna is among the most adverse fifth of the
 * 15 comunas on that indicator (terciles of 15 = top or bottom 5). Two rules are
 * reported side by side: the strict rule (all three conditions) and the
 * two-of-three rule. Pure: no file access, no React.
 *
 * Runtime imports keep their `.ts` extensions so Node can run the tests.
 */
import type { Language } from "./language";
import { sourceIds as allSourceIds, type L10n, type SourceId } from "./indicators.ts";

export type CriterionId = "elderlyPercentage" | "surfaceTemperature" | "vegetation";
export type Adverse = "high" | "low";

export const CRITERIA: {
  id: CriterionId;
  adverse: Adverse;
  label: L10n;
  unit: string;
  digits: number;
  sources: SourceId[];
}[] = [
  {
    id: "elderlyPercentage",
    adverse: "high",
    label: { es: "Población de 65 años y más alta", en: "High share aged 65 and over" },
    unit: "%",
    digits: 1,
    sources: ["censusAge65"],
  },
  {
    id: "surfaceTemperature",
    adverse: "high",
    label: { es: "Temperatura de la superficie alta", en: "High surface temperature" },
    unit: " °C",
    digits: 1,
    sources: ["landsat"],
  },
  {
    id: "vegetation",
    adverse: "low",
    label: { es: "Vegetación (NDVI) baja", en: "Low vegetation (NDVI)" },
    unit: "",
    digits: 2,
    sources: ["landsat"],
  },
];

/** Comunas in the adverse tercile of 15 units. */
export const TERCILE_SIZE = 5;

export type CriterionResult = {
  criterion: CriterionId;
  value: number | null;
  /** 1 = most adverse of the 15 comunas on this indicator. */
  rank: number | null;
  met: boolean;
};

export type ComunaFinding = {
  comuna: number;
  /** How many of the three conditions the comuna meets. */
  count: number;
  results: CriterionResult[];
};

export type FindingsResult = {
  /** Every comuna meeting all three conditions. */
  strict: ComunaFinding[];
  /** Every comuna meeting at least two, strict matches included. */
  twoOfThree: ComunaFinding[];
  /** All 15 comunas, for the full table. */
  all: ComunaFinding[];
};

export type ValuesByCriterion = Partial<Record<CriterionId, Record<string, number | null | undefined>>>;

/** 1-based rank of each comuna on one criterion, 1 = most adverse; null without a value. */
export function adverseRanks(
  values: Record<string, number | null | undefined>,
  adverse: Adverse,
): Record<string, number | null> {
  const entries = Object.entries(values).filter(
    (entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]),
  );
  const ranks: Record<string, number | null> = {};
  for (const [comuna] of Object.entries(values)) ranks[comuna] = null;
  for (const [comuna, value] of entries) {
    const moreAdverse = entries.filter(([, other]) =>
      adverse === "high" ? other > value : other < value,
    ).length;
    ranks[comuna] = moreAdverse + 1;
  }
  return ranks;
}

/**
 * Findings for the given comuna values. A comuna is met on a criterion when it
 * is within the adverse tercile: rank ≤ TERCILE_SIZE. Ties share a rank, so a
 * tie at the cut-off can put more than five comunas in a tercile; that is kept
 * as is and stated on the page.
 */
export function findComunas(values: ValuesByCriterion): FindingsResult {
  const comunas = Array.from({ length: 15 }, (_, i) => String(i + 1));
  const ranks = Object.fromEntries(
    CRITERIA.map((criterion) => {
      const series = values[criterion.id] ?? {};
      return [criterion.id, adverseRanks(
        Object.fromEntries(comunas.map((c) => [c, series[c]])),
        criterion.adverse,
      )];
    }),
  ) as Record<CriterionId, Record<string, number | null>>;

  const all: ComunaFinding[] = comunas.map((comuna) => {
    const results: CriterionResult[] = CRITERIA.map((criterion) => {
      const rank = ranks[criterion.id][comuna];
      const value = values[criterion.id]?.[comuna] ?? null;
      return {
        criterion: criterion.id,
        value,
        rank,
        met: rank !== null && rank <= TERCILE_SIZE,
      };
    });
    return { comuna: Number(comuna), count: results.filter((r) => r.met).length, results };
  });

  const byCount = (a: ComunaFinding, b: ComunaFinding) =>
    b.count - a.count || a.comuna - b.comuna;
  return {
    strict: all.filter((f) => f.count === CRITERIA.length).sort(byCount),
    twoOfThree: all.filter((f) => f.count >= 2).sort(byCount),
    all: [...all].sort((a, b) => a.comuna - b.comuna),
  };
}

/** Sources behind the findings, in registry order. */
export function findingSources(): SourceId[] {
  const used = new Set(CRITERIA.flatMap((c) => c.sources));
  return allSourceIds.filter((id) => used.has(id));
}

export function criterionLabel(id: CriterionId, language: Language): string {
  return CRITERIA.find((c) => c.id === id)!.label[language];
}

export const RULE_TEXT: Record<Language, { strict: string; twoOfThree: string; method: string }> = {
  es: {
    strict:
      "Regla estricta: la comuna está en el tercio más desfavorable en las tres condiciones a la vez.",
    twoOfThree:
      "Regla de dos de tres: la comuna está en el tercio más desfavorable en al menos dos de las tres condiciones.",
    method:
      "Tercio más desfavorable = las 5 comunas más desfavorables de 15 en cada indicador (los empates en el límite pueden añadir comunas). Son posiciones relativas entre comunas: no es un puntaje ni una predicción.",
  },
  en: {
    strict:
      "Strict rule: the comuna is in the least favourable tercile on all three conditions at once.",
    twoOfThree:
      "Two-of-three rule: the comuna is in the least favourable tercile on at least two of the three conditions.",
    method:
      "Least favourable tercile = the 5 most adverse of 15 comunas on each indicator (ties at the cut-off can add comunas). These are relative positions among comunas: not a score or a prediction.",
  },
};
