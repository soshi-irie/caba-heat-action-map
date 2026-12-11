/**
 * Region-profile logic: where one region's value falls among all regions at the
 * same level (15 comunas or 3,820 census radios). Pure functions, no data
 * loading and no formatting of the value itself.
 *
 * A position among regions is descriptive. It is not a vulnerability score and
 * rows must never be added together into one.
 *
 * Keep runtime imports out of this file (type imports only): the tests load it
 * directly with Node.
 */
import type { Dimension, Direction } from "./indicators";
import type { Language } from "./language";

export type Level = "comuna" | "radio";

export type RowInput = {
  id: string;
  dimension: Dimension;
  direction: Direction;
  /** Whether the indicator exists at this level at all. */
  available: boolean;
  /** This region's value; null when the data has none for it. */
  value: number | null;
  /** Values of every region at this level, this region's own included. */
  reference: readonly (number | null | undefined)[];
  /** The region's figure rests on too little data (for example a tiny radio). */
  unreliable?: boolean;
};

/** Where the value sits relative to what is favorable for the indicator. */
export type Standing = "less-favorable" | "middle" | "more-favorable";

export type ProfileRow = {
  id: string;
  dimension: Dimension;
  direction: Direction;
  /** `unavailable`: no such indicator at this level. `no-data`: no value for this region. */
  status: "ok" | "no-data" | "unavailable";
  value: number | null;
  /** Regions with a value in the reference set. */
  n: number;
  /** Mid-rank percentile of the raw value, 0–100. */
  percentile: number | null;
  /** Share of regions with a strictly lower / strictly higher value, 0–100. */
  lowerShare: number | null;
  higherShare: number | null;
  /** 1 = highest value. Equal values share a rank. */
  highRank: number | null;
  /** 1 = lowest value. */
  lowRank: number | null;
  /** Other regions with exactly this value. */
  ties: number;
  /** Mid-rank percentile oriented to the indicator: higher = less favorable. */
  worseThan: number | null;
  standing: Standing | null;
  unreliable: boolean;
};

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Mid-rank percentile (0–100) of `value` among `values`; null with no numeric values. */
export function percentileRank(
  value: number,
  values: readonly (number | null | undefined)[],
): number | null {
  let n = 0;
  let below = 0;
  let equal = 0;
  for (const other of values) {
    if (!isNumber(other)) continue;
    n++;
    if (other < value) below++;
    else if (other === value) equal++;
  }
  return n === 0 ? null : ((below + equal / 2) / n) * 100;
}

/** Terciles of the oriented percentile; undefined below three regions. */
export function standingOf(worseThan: number | null, n: number): Standing | null {
  if (worseThan === null || n < 3) return null;
  if (worseThan >= (200 / 3)) return "less-favorable";
  if (worseThan <= 100 / 3) return "more-favorable";
  return "middle";
}

export function buildRow(input: RowInput): ProfileRow {
  const base = {
    id: input.id,
    dimension: input.dimension,
    direction: input.direction,
    unreliable: input.unreliable ?? false,
  };
  const empty = {
    value: null,
    n: 0,
    percentile: null,
    lowerShare: null,
    higherShare: null,
    highRank: null,
    lowRank: null,
    ties: 0,
    worseThan: null,
    standing: null,
  };
  if (!input.available) return { ...base, ...empty, status: "unavailable" };

  const numbers = input.reference.filter(isNumber);
  if (!isNumber(input.value)) {
    return { ...base, ...empty, n: numbers.length, status: "no-data" };
  }

  const value = input.value;
  const n = numbers.length;
  const lower = numbers.filter((other) => other < value).length;
  const higher = numbers.filter((other) => other > value).length;
  // The region's own value counts once as an equal; ties are the others.
  const equal = numbers.length - lower - higher;
  const percentile = percentileRank(value, numbers);
  const worseThan =
    percentile === null
      ? null
      : input.direction === "higher-worse"
        ? percentile
        : 100 - percentile;

  return {
    ...base,
    status: "ok",
    value,
    n,
    percentile,
    lowerShare: n === 0 ? null : (lower / n) * 100,
    higherShare: n === 0 ? null : (higher / n) * 100,
    highRank: higher + 1,
    lowRank: lower + 1,
    ties: Math.max(equal - 1, 0),
    worseThan,
    standing: standingOf(worseThan, n),
  };
}

function ordinal(position: number, language: Language): string {
  if (language === "es") return `${position}.º`;
  const lastTwo = position % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${position}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[position % 10] ?? "th";
  return `${position}${suffix}`;
}

const standingText: Record<Standing, Record<Language, string>> = {
  "less-favorable": { es: "menos favorable", en: "less favorable" },
  "more-favorable": { es: "más favorable", en: "more favorable" },
  middle: { es: "", en: "" },
};

/**
 * Sentence placing a row among its regions, and, separately, whether that
 * position is on the less or more favorable side for the indicator.
 */
export function describeStanding(
  row: ProfileRow,
  level: Level,
  language: Language,
): { position: string; standing: string | null } | null {
  if (row.status !== "ok" || row.highRank === null || row.lowRank === null) return null;
  const es = language === "es";
  const number = (value: number) => value.toLocaleString(es ? "es-AR" : "en-US");
  const standing = row.standing && row.standing !== "middle" ? standingText[row.standing][language] : null;
  const unit = level === "comuna" ? "comunas" : "radios";

  if (row.highRank === 1 && row.lowRank === 1) {
    return {
      position: es
        ? `Mismo valor en ${level === "comuna" ? "las" : "los"} ${number(row.n)} ${unit}`
        : `Same value in all ${number(row.n)} ${unit}`,
      standing: null,
    };
  }

  if (level === "comuna") {
    const useHigh = row.highRank <= row.lowRank;
    const rank = useHigh ? row.highRank : row.lowRank;
    const side = useHigh ? (es ? "más alto" : "highest") : es ? "más bajo" : "lowest";
    const tied = row.ties > 0 ? (es ? " (empatado)" : " (tied)") : "";
    const position = es
      ? rank === 1
        ? `El ${side} de las ${number(row.n)} comunas${tied}`
        : `${ordinal(rank, language)} ${side} de ${number(row.n)} comunas${tied}`
      : rank === 1
        ? `${side[0].toUpperCase()}${side.slice(1)} of ${number(row.n)} comunas${tied}`
        : `${ordinal(rank, language)} ${side} of ${number(row.n)} comunas${tied}`;
    return { position, standing };
  }

  // Floored so that 99.97% never reads as 100%.
  const lower = Math.floor(row.lowerShare ?? 0);
  const higher = Math.floor(row.higherShare ?? 0);
  const useHigher = (row.lowerShare ?? 0) >= (row.higherShare ?? 0);
  const position = useHigher
    ? es
      ? `Más alto que el ${lower}% de los ${number(row.n)} radios`
      : `Higher than ${lower}% of the ${number(row.n)} radios`
    : es
      ? `Más bajo que el ${higher}% de los ${number(row.n)} radios`
      : `Lower than ${higher}% of the ${number(row.n)} radios`;
  return { position, standing };
}

export type Section = { dimension: Dimension; rows: ProfileRow[] };

/** Rows grouped by dimension in the given order; a dimension with no rows stays, empty. */
export function groupByDimension(
  rows: readonly ProfileRow[],
  order: readonly Dimension[],
): Section[] {
  return order.map((dimension) => ({
    dimension,
    rows: rows.filter((row) => row.dimension === dimension),
  }));
}
