import argparse
import csv
import io
import json
import zipfile
from collections import defaultdict
from pathlib import Path

REPO_DIR = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE = REPO_DIR / "local" / "data-to-be-verified" / "censo-2022-caba.zip"
PERSON_FILE = "02-caba-2022-persona.csv"
RADIOS = REPO_DIR / "frontend" / "public" / "radios.geojson"
COMUNA_REFERENCE = REPO_DIR / "frontend" / "public" / "elderly-population.json"
OUTPUT = REPO_DIR / "frontend" / "public" / "elderly-population-radios.json"
COMUNA_OUTPUT = REPO_DIR / "frontend" / "public" / "elderly-population-comunas.json"
AGE_GROUP_VARIABLE = "PERSONA_EDADGRU"
ELDERLY_CATEGORY = "3"  # "65 AÑOS Y MÁS"
AGE_CATEGORIES = {"1", "2", "3"}
SMALL_POPULATION = 50
# The reference has one decimal, so a rounded value can differ by 0.05.
COMUNA_TOLERANCE_POINTS = 0.1


def count_age_groups(rows) -> dict[str, dict[str, int]]:
    """Sum persons by radio and age-group category from long-format census rows."""
    counts: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for row in rows:
        if row["cod_variable"] != AGE_GROUP_VARIABLE:
            continue
        category = row["cod_categoria"]
        if category not in AGE_CATEGORIES:
            raise ValueError(f"Unexpected age category {category!r} in {row['codigo']}")
        counts[row["codigo"]][category] += int(row["cantidad"])
    return counts


def read_person_rows(source: Path):
    with zipfile.ZipFile(source) as archive:
        with archive.open(PERSON_FILE) as raw:
            yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))


def build_elderly_share(counts, expected_population: dict[str, int]) -> dict:
    """Return per-radio 65+ counts and shares, failing on any inconsistency."""
    missing = expected_population.keys() - counts.keys()
    extra = counts.keys() - expected_population.keys()
    if missing or extra:
        raise ValueError(
            f"Radio mismatch: {len(missing)} missing, {len(extra)} unexpected "
            f"({sorted(missing)[:3]}, {sorted(extra)[:3]})"
        )

    result = {}
    for radio, categories in sorted(counts.items()):
        total = sum(categories.values())
        if total != expected_population[radio]:
            raise ValueError(
                f"Radio {radio}: age groups sum to {total}, "
                f"boundary file says {expected_population[radio]}"
            )
        if total == 0:
            raise ValueError(f"Radio {radio} has no population")
        elderly = categories.get(ELDERLY_CATEGORY, 0)
        entry = {
            "elderly": elderly,
            "total": total,
            "percentage": round(elderly / total * 100, 2),
        }
        if total < SMALL_POPULATION:
            entry["small_population"] = True
        result[radio] = entry
    return result


def build_comuna_counts(shares: dict, radio_comuna: dict[str, int]) -> dict:
    """Sum radio counts into comunas. Percentages are recomputed from the counts."""
    elderly: dict[int, int] = defaultdict(int)
    total: dict[int, int] = defaultdict(int)
    for radio, entry in shares.items():
        comuna = radio_comuna[radio]
        elderly[comuna] += entry["elderly"]
        total[comuna] += entry["total"]
    return {
        str(comuna): {
            "elderly": elderly[comuna],
            "total": total[comuna],
            "percentage": round(elderly[comuna] / total[comuna] * 100, 2),
        }
        for comuna in sorted(total)
    }


def compare_with_comunas(
    shares: dict, radio_comuna: dict[str, int], reference: dict[str, float]
) -> list[tuple[int, float, float]]:
    """Roll radios up to comunas and return (comuna, computed, reference) rows
    that differ by more than the tolerance."""
    elderly, total = defaultdict(int), defaultdict(int)
    for radio, entry in shares.items():
        comuna = radio_comuna[radio]
        elderly[comuna] += entry["elderly"]
        total[comuna] += entry["total"]
    rows = []
    for comuna in sorted(total):
        computed = elderly[comuna] / total[comuna] * 100
        expected = reference[str(comuna)]
        rows.append((comuna, round(computed, 2), expected))
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description="65+ share per census radio.")
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    args = parser.parse_args()

    with RADIOS.open(encoding="utf-8") as file:
        features = json.load(file)["features"]
    expected_population = {f["properties"]["id"]: f["properties"]["population"] for f in features}
    radio_comuna = {f["properties"]["id"]: f["properties"]["comuna"] for f in features}

    shares = build_elderly_share(
        count_age_groups(read_person_rows(args.source)), expected_population
    )

    with COMUNA_REFERENCE.open(encoding="utf-8") as file:
        reference = json.load(file)
    comparison = compare_with_comunas(shares, radio_comuna, reference)
    print("comuna  computed  reference  difference")
    failures = []
    for comuna, computed, expected in comparison:
        difference = computed - expected
        print(f"{comuna:>6}  {computed:>8.2f}  {expected:>9.1f}  {difference:>+10.2f}")
        if abs(difference) > COMUNA_TOLERANCE_POINTS:
            failures.append(comuna)
    if failures:
        raise ValueError(
            f"Comunas differ from {COMUNA_REFERENCE.name} by more than "
            f"{COMUNA_TOLERANCE_POINTS} points: {failures}"
        )

    counts = build_comuna_counts(shares, radio_comuna)
    with COMUNA_OUTPUT.open("w", encoding="utf-8") as file:
        json.dump(counts, file, ensure_ascii=False, indent=2, allow_nan=False)
        file.write("\n")
    print(f"Wrote {len(counts)} comuna counts to {COMUNA_OUTPUT}")

    with OUTPUT.open("w", encoding="utf-8") as file:
        json.dump(shares, file, separators=(",", ":"), allow_nan=False)
        file.write("\n")
    small = sum("small_population" in entry for entry in shares.values())
    percentages = sorted(entry["percentage"] for entry in shares.values())
    print(
        f"Wrote {len(shares)} radios to {OUTPUT} ({OUTPUT.stat().st_size / 1e3:.0f} KB); "
        f"{small} under {SMALL_POPULATION} residents; share range "
        f"{percentages[0]}-{percentages[-1]}%, median {percentages[len(percentages) // 2]}%"
    )


if __name__ == "__main__":
    main()
