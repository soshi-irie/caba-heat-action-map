import argparse
import csv
import json
import math
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[1]
GREEN_SPACE_SOURCE = DATA_DIR / "static" / "espacios-verdes-por-comuna.csv"
GREEN_SPACE_OUTPUT = DATA_DIR.parent / "frontend" / "public" / "green-spaces.json"
VALID_COMUNAS = {str(n) for n in range(1, 16)}


def create_green_space_data(source: Path) -> list[dict[str, int | float]]:
    with source.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        required = {"comuna", "año", "superficie_por_habitante"}
        if reader.fieldnames is None or not required.issubset(reader.fieldnames):
            raise ValueError(f"{source}: missing required CSV columns")

        rows = []
        for line, row in enumerate(reader, start=2):
            try:
                year = int(row["año"])
            except (TypeError, ValueError) as error:
                raise ValueError(f"Line {line}: invalid year") from error
            rows.append((line, year, row))

    if not rows:
        raise ValueError(f"{source}: no green-space records")

    latest_year = max(year for _, year, _ in rows)
    records = {}
    for line, year, row in rows:
        if year != latest_year or row["comuna"].strip() == "Total":
            continue
        comuna = row["comuna"].strip()
        if comuna not in VALID_COMUNAS or comuna in records:
            raise ValueError(f"Line {line}: invalid or duplicate comuna {comuna!r}")
        try:
            value = float(row["superficie_por_habitante"])
        except (TypeError, ValueError) as error:
            raise ValueError(f"Line {line}: invalid green-space value") from error
        if not math.isfinite(value) or value < 0:
            raise ValueError(f"Line {line}: invalid green-space value")
        records[comuna] = {
            "comuna": int(comuna),
            "year": year,
            "green_space_hectares_per_1000_inhabitants": value,
        }

    if records.keys() != VALID_COMUNAS:
        raise ValueError(
            f"Missing comunas for {latest_year}: {sorted(VALID_COMUNAS - records.keys(), key=int)}"
        )
    return [records[comuna] for comuna in sorted(records, key=int)]


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare datasets for the map.")
    parser.add_argument("--dataset", choices=("green-space",), default="green-space")
    args = parser.parse_args()

    records = create_green_space_data(GREEN_SPACE_SOURCE)
    with GREEN_SPACE_OUTPUT.open("w", encoding="utf-8") as file:
        json.dump(records, file, ensure_ascii=False, indent=2, allow_nan=False)
        file.write("\n")
    print(f"Wrote {len(records)} comuna records to {GREEN_SPACE_OUTPUT}")


if __name__ == "__main__":
    main()
