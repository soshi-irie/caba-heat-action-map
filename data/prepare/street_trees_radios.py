"""Street trees per hectare, per census radio and per comuna.

Each recorded street tree is assigned to the census radio whose polygon contains
it, in a metric projection (UTM zone 21S, EPSG:32721). A radio's density is its
tree count divided by its area in hectares; comunas are sums of their radios.
A radio with no trees has density 0, not missing data. Empty tree pits and
records without coordinates are excluded, as in the earlier 1 km grid.

Run from data/:
    uv run python -m prepare.street_trees_radios
"""

import csv
import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
import pyproj
import shapely
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

DATA_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = DATA_DIR.parent
PUBLIC = REPO_DIR / "frontend" / "public"
SOURCE = DATA_DIR / "static" / "arbolado-publico-lineal-2017-2018.csv"
RADIOS = PUBLIC / "radios.geojson"
RADIO_OUTPUT = PUBLIC / "street-trees-radios.json"
COMUNA_OUTPUT = PUBLIC / "street-trees-comunas.json"
VALID_COMUNAS = {str(n) for n in range(1, 16)}
SQUARE_METRES_PER_HECTARE = 10_000
TO_METRES = pyproj.Transformer.from_crs("EPSG:4326", "EPSG:32721", always_xy=True)


def read_tree_points(source: Path) -> tuple[list[tuple[float, float]], Counter]:
    """Longitude/latitude of each tree with usable coordinates, plus exclusion counts."""
    points = []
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

            points.append((longitude, latitude))
            totals["included"] += 1
    return points, totals


def radio_densities(points_metres, radios_metres):
    """Trees, hectares and trees per hectare for each radio, and the trees inside none.

    `radios_metres` maps radio id to a polygon in metres; `points_metres` is a list
    of (x, y) in metres. A radio with no area gets None for its density.
    """
    ids = sorted(radios_metres)
    index = STRtree([radios_metres[radio_id] for radio_id in ids])
    trees = Counter()
    outside = 0
    for x, y in points_metres:
        point = Point(x, y)
        hits = sorted(ids[i] for i in index.query(point, predicate="intersects"))
        if hits:
            trees[hits[0]] += 1
        else:
            outside += 1

    densities = {}
    for radio_id in ids:
        hectares = radios_metres[radio_id].area / SQUARE_METRES_PER_HECTARE
        if hectares <= 0:
            densities[radio_id] = None
            continue
        densities[radio_id] = {
            "trees": trees[radio_id],
            "hectares": hectares,
            "per_ha": trees[radio_id] / hectares,
        }
    return densities, outside


def project(geometry):
    return shapely.transform(
        geometry,
        lambda coords: np.column_stack(TO_METRES.transform(coords[:, 0], coords[:, 1])),
    )


def main() -> None:
    radio_features = json.loads(RADIOS.read_text(encoding="utf-8"))["features"]
    comuna_of = {}
    radios = {}
    for feature in radio_features:
        radio_id = feature["properties"]["id"]
        radios[radio_id] = shapely.make_valid(project(shape(feature["geometry"])))
        comuna_of[radio_id] = str(feature["properties"]["comuna"])

    lonlat, totals = read_tree_points(SOURCE)
    points = [TO_METRES.transform(lon, lat) for lon, lat in lonlat]
    densities, outside = radio_densities(points, radios)
    if outside:
        print(f"Warning: {outside} trees fall outside every radio and are not counted.")

    radio_output = {}
    comuna_totals = {}
    for radio_id in sorted(densities):
        entry = densities[radio_id]
        if entry is None:
            radio_output[radio_id] = None
            continue
        radio_output[radio_id] = {
            "trees": entry["trees"],
            "hectares": round(entry["hectares"], 2),
            "per_ha": round(entry["per_ha"], 2),
        }
        comuna = comuna_of[radio_id]
        trees_sum, hectares_sum = comuna_totals.get(comuna, (0, 0.0))
        comuna_totals[comuna] = (trees_sum + entry["trees"], hectares_sum + entry["hectares"])

    comuna_output = {
        comuna: {
            "trees": trees,
            "hectares": round(hectares, 2),
            "per_ha": round(trees / hectares, 2),
        }
        for comuna, (trees, hectares) in sorted(comuna_totals.items(), key=lambda item: int(item[0]))
    }

    RADIO_OUTPUT.write_text(json.dumps(radio_output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    COMUNA_OUTPUT.write_text(json.dumps(comuna_output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counted = sum(entry["trees"] for entry in radio_output.values() if entry)
    print(
        f"Processed {totals['records']} records: {totals['included']} with coordinates, "
        f"{counted} counted in {len(radio_output)} radios; {totals['empty_pits']} empty pits "
        f"and {totals['missing_coordinates']} records without coordinates excluded."
    )


if __name__ == "__main__":
    main()
