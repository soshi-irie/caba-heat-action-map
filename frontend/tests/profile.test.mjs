import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRow,
  describeStanding,
  groupByDimension,
  percentileRank,
  standingOf,
} from "../app/profile.ts";

const row = (overrides = {}) =>
  buildRow({
    id: "x",
    dimension: "exposure",
    direction: "higher-worse",
    available: true,
    value: 5,
    reference: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    ...overrides,
  });

test("percentile is a mid-rank: ties split, nulls and non-numbers ignored", () => {
  assert.equal(percentileRank(5, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 45);
  assert.equal(percentileRank(5, [5, 5, 5, 5]), 50);
  assert.equal(percentileRank(1, [1, 2, 3]), (0.5 / 3) * 100);
  // Only 1, 2 and 3 count: n = 3, two below and one tie.
  assert.equal(percentileRank(3, [1, 2, null, undefined, NaN, 3]), (2.5 / 3) * 100);
  assert.equal(percentileRank(5, []), null);
  assert.equal(percentileRank(5, [null, undefined]), null);
});

test("percentile never decreases as the value grows", () => {
  const reference = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5];
  const values = [...new Set(reference)].sort((a, b) => a - b);
  const percentiles = values.map((v) => percentileRank(v, reference));
  for (let i = 1; i < percentiles.length; i++) assert.ok(percentiles[i] > percentiles[i - 1]);
});

test("ranks count from both ends and equal values share a rank", () => {
  const top = row({ value: 10 });
  assert.equal(top.highRank, 1);
  assert.equal(top.lowRank, 10);
  const tied = row({ value: 5, reference: [5, 5, 7, 1] });
  assert.equal(tied.ties, 1);
  assert.equal(tied.highRank, 2); // one value (7) is higher
  assert.equal(tied.lowRank, 2); // one value (1) is lower
});

test("direction flips what 'worse than' means, not the percentile of the value", () => {
  const worse = row({ direction: "higher-worse", value: 9 });
  const better = row({ direction: "higher-better", value: 9 });
  assert.equal(worse.percentile, better.percentile);
  assert.equal(worse.worseThan, 85);
  assert.equal(better.worseThan, 15);
  assert.equal(worse.standing, "less-favorable");
  assert.equal(better.standing, "more-favorable");
});

test("standing uses terciles and is withheld for fewer than three regions", () => {
  assert.equal(standingOf(66.7, 15), "less-favorable");
  assert.equal(standingOf(66.6, 15), "middle");
  assert.equal(standingOf(33.3, 15), "more-favorable");
  assert.equal(standingOf(50, 15), "middle");
  assert.equal(standingOf(90, 2), null);
  assert.equal(standingOf(null, 15), null);
});

test("unavailable and missing values are distinguished and carry no numbers", () => {
  const unavailable = row({ available: false });
  assert.equal(unavailable.status, "unavailable");
  assert.equal(unavailable.percentile, null);
  const noData = row({ value: null, reference: [1, null, 3] });
  assert.equal(noData.status, "no-data");
  assert.equal(noData.n, 2);
  assert.equal(noData.standing, null);
  assert.equal(row({ value: NaN }).status, "no-data");
});

test("the unreliable flag passes through without changing the numbers", () => {
  assert.equal(row({ unreliable: true }).unreliable, true);
  assert.equal(row({ unreliable: true }).percentile, row().percentile);
  assert.equal(row().unreliable, false);
});

test("comuna wording names the closer end and flags ties, in both languages", () => {
  const reference = Array.from({ length: 15 }, (_, i) => i + 1);
  assert.equal(describeStanding(row({ value: 8, reference }), "comuna", "en").position, "8th highest of 15 comunas");
  assert.equal(describeStanding(row({ value: 3, reference }), "comuna", "en").position, "3rd lowest of 15 comunas");
  assert.equal(describeStanding(row({ value: 15, reference }), "comuna", "en").position, "Highest of 15 comunas");
  assert.equal(describeStanding(row({ value: 1, reference }), "comuna", "es").position, "El más bajo de las 15 comunas");
  assert.equal(describeStanding(row({ value: 4, reference }), "comuna", "es").position, "4.º más bajo de 15 comunas");
  const tied = row({ value: 4, reference: [4, 4, 9, 10] });
  assert.match(describeStanding(tied, "comuna", "en").position, /tied/);
  assert.match(describeStanding(tied, "comuna", "es").position, /empatado/);
});

test("English ordinals handle the teens", () => {
  const reference = Array.from({ length: 30 }, (_, i) => i + 1);
  const at = (rankFromTop) => row({ value: 31 - rankFromTop, reference });
  for (const [rank, expected] of [[11, "11th"], [12, "12th"], [13, "13th"], [2, "2nd"]]) {
    assert.match(describeStanding(at(rank), "comuna", "en").position, new RegExp(`^${expected} highest`));
  }
  assert.match(describeStanding(row({ value: 22, reference }), "comuna", "en").position, /^9th highest/);
});

test("radio wording is floored so 99.97% never reads as 100%", () => {
  const reference = Array.from({ length: 3820 }, (_, i) => i);
  const top = row({ value: 3819, reference });
  assert.equal(describeStanding(top, "radio", "en").position, "Higher than 99% of the 3,820 radios");
  const bottom = row({ value: 0, reference });
  assert.equal(describeStanding(bottom, "radio", "en").position, "Lower than 99% of the 3,820 radios");
  assert.equal(describeStanding(top, "radio", "es").position, "Más alto que el 99% de los 3.820 radios");
});

test("a value shared by every region says so instead of ranking", () => {
  const same = row({ value: 2, reference: [2, 2, 2, 2] });
  assert.equal(describeStanding(same, "radio", "en").position, "Same value in all 4 radios");
  assert.equal(describeStanding(same, "comuna", "es").position, "Mismo valor en las 4 comunas");
});

test("the favorable-side note appears only at the tails and in the right language", () => {
  const reference = Array.from({ length: 15 }, (_, i) => i + 1);
  const hot = describeStanding(row({ value: 14, reference, direction: "higher-worse" }), "comuna", "en");
  assert.equal(hot.standing, "less favorable");
  const greenButHigh = describeStanding(row({ value: 14, reference, direction: "higher-better" }), "comuna", "es");
  assert.equal(greenButHigh.standing, "más favorable");
  assert.equal(describeStanding(row({ value: 8, reference }), "comuna", "en").standing, null);
});

test("rows without data produce no sentence", () => {
  assert.equal(describeStanding(row({ value: null }), "radio", "en"), null);
  assert.equal(describeStanding(row({ available: false }), "radio", "en"), null);
});

test("grouping keeps the dimension order and keeps empty sections", () => {
  const rows = [
    row({ id: "a", dimension: "capacity" }),
    row({ id: "b", dimension: "exposure" }),
    row({ id: "c", dimension: "capacity" }),
  ];
  const sections = groupByDimension(rows, ["exposure", "sensitivity", "capacity"]);
  assert.deepEqual(sections.map((s) => s.dimension), ["exposure", "sensitivity", "capacity"]);
  assert.deepEqual(sections.map((s) => s.rows.map((r) => r.id)), [["b"], [], ["a", "c"]]);
});
