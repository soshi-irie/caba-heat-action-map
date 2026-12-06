import argparse
import csv
import json
import math
from collections import Counter
from pathlib import Path

from pyproj import Transformer

DATA_DIR = Path(__file__).resolve().parent
SOURCE = DATA_DIR / "static" / "arbolado-publico-lineal-2017-2018.csv"
OUTPUT = DATA_DIR.parent / "frontend" / "public" / "street-trees-grid.geojson"
GREEN_SPACE_SOURCE = DATA_DIR / "static" / "espacios-verdes-por-comuna.csv"
GREEN_SPACE_OUTPUT = DATA_DIR.parent / "frontend" / "public" / "green-spaces.json"
GRID_SIZE_METERS = 1000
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


def create_tree_grid(source: Path) -> tuple[dict, Counter]:
    to_meters = Transformer.from_crs("EPSG:4326", "EPSG:32721", always_xy=True)
    to_wgs84 = Transformer.from_crs("EPSG:32721", "EPSG:4326", always_xy=True)
    cells = Counter()
    totals = Counter()
    seen_ids = set()

    with source.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        required = {"long", "lat", "nro_registro", "comuna", "estado_plantera"}
        if reader.fieldnames is None or not required.issubset(reader.fieldnames):
            raise ValueError(f"{source}: missing required CSV columns")

        for line, row in enumerate(reader, start=2):
            totals["records"] += 1
            record_id = row["nro_registro"].strip()
            comuna = row["comuna"].strip()
            if not record_id or record_id in seen_ids:
                raise ValueError(
                    f"Line {line}: missing or duplicate record ID {record_id!r}"
                )
            seen_ids.add(record_id)
            if comuna not in VALID_COMUNAS:
                raise ValueError(f"Line {line}: invalid comuna {comuna!r}")

            if row["estado_plantera"].strip().casefold() == "vacía":
                totals["empty_pits"] += 1
                continue

            longitude = row["long"].strip()
            latitude = row["lat"].strip()
            if not longitude and not latitude:
                totals["missing_coordinates"] += 1
                continue
            if not longitude or not latitude:
                raise ValueError(f"Line {line}: incomplete coordinates")
            try:
                longitude = float(longitude)
                latitude = float(latitude)
            except ValueError as error:
                raise ValueError(f"Line {line}: invalid coordinates") from error
            if not (
                math.isfinite(longitude)
                and math.isfinite(latitude)
                and -60 <= longitude <= -54
                and -80 <= latitude <= 0
            ):
                raise ValueError(f"Line {line}: coordinates outside UTM zone 21S")

            east, north = to_meters.transform(longitude, latitude, errcheck=True)
            cell = (
                math.floor(east / GRID_SIZE_METERS),
                math.floor(north / GRID_SIZE_METERS),
            )
            cells[cell] += 1
            totals["included"] += 1

    features = []
    for (column, row), count in sorted(cells.items()):
        east = column * GRID_SIZE_METERS
        north = row * GRID_SIZE_METERS
        corners = [
            (east, north),
            (east + GRID_SIZE_METERS, north),
            (east + GRID_SIZE_METERS, north + GRID_SIZE_METERS),
            (east, north + GRID_SIZE_METERS),
            (east, north),
        ]
        ring = [list(to_wgs84.transform(x, y, errcheck=True)) for x, y in corners]
        features.append(
            {
                "type": "Feature",
                "properties": {"tree_count": count},
                "geometry": {"type": "Polygon", "coordinates": [ring]},
            }
        )

    return {
        "type": "FeatureCollection",
        "grid_size_meters": GRID_SIZE_METERS,
        "grid_crs": "EPSG:32721",
        "survey_period": "2017-2018",
        "features": features,
    }, totals


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare datasets for the map.")
    parser.add_argument("--dataset", choices=("trees", "green-space"), default="trees")
    args = parser.parse_args()

    if args.dataset == "green-space":
        records = create_green_space_data(GREEN_SPACE_SOURCE)
        with GREEN_SPACE_OUTPUT.open("w", encoding="utf-8") as file:
            json.dump(records, file, ensure_ascii=False, indent=2, allow_nan=False)
            file.write("\n")
        print(f"Wrote {len(records)} comuna records to {GREEN_SPACE_OUTPUT}")
        return

    grid, totals = create_tree_grid(SOURCE)
    with OUTPUT.open("w", encoding="utf-8") as file:
        json.dump(
            grid, file, ensure_ascii=False, separators=(",", ":"), allow_nan=False
        )
        file.write("\n")

    print(
        f"Processed {totals['records']} records: {totals['included']} included in "
        f"{len(grid['features'])} cells, {totals['empty_pits']} empty pits excluded, "
        f"{totals['missing_coordinates']} missing coordinates excluded."
    )
    print(f"Wrote {OUTPUT}")


if __name__ == "__main__":
    main()
