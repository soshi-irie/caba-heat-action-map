"""Street-tree deficit: trees needed so each census radio has at least one tree per
N residents, counting only the trees the street-tree data records there.

Tree counts come from street_trees_radios.py (empty tree pits and records without
coordinates excluded). A radio's requirement is ceil(residents / N); its deficit is
the requirement minus its trees, never below zero. Radios under 50 residents are
reported but left out of comuna and city totals, because a rounding-up requirement
for a handful of people is not meaningful.

Run from data/:
    uv run python -m analysis.trees
"""

import json
import math
from pathlib import Path

import shapely
from shapely.geometry import shape

from prepare.street_trees_radios import SOURCE, TO_METRES, project, radio_densities, read_tree_points

DATA_DIR = Path(__file__).resolve().parents[1]
RADIOS = DATA_DIR.parent / "frontend" / "public" / "radios.geojson"
OUTPUT = DATA_DIR / "output" / "tree-deficit.json"
RESIDENTS_PER_TREE = 5
SMALL_POPULATION = 50


def required_trees(residents, residents_per_tree=RESIDENTS_PER_TREE):
    return math.ceil(residents / residents_per_tree)


def tree_deficit(trees, residents, residents_per_tree=RESIDENTS_PER_TREE):
    return max(0, required_trees(residents, residents_per_tree) - trees)


def summarise(radios, residents_per_tree=RESIDENTS_PER_TREE, min_residents=SMALL_POPULATION):
    """Per-radio deficits, plus comuna and city totals over radios with enough residents.

    `radios` maps radio id to (comuna, trees, residents).
    """
    entries = {}
    comunas = {}
    for radio_id in sorted(radios):
        comuna, trees, residents = radios[radio_id]
        deficit = tree_deficit(trees, residents, residents_per_tree)
        small = residents < min_residents
        entries[radio_id] = {"trees": trees, "residents": residents, "deficit": deficit, "small_population": small}
        if small:
            continue
        totals = comunas.setdefault(comuna, {"trees": 0, "required": 0, "deficit": 0, "residents": 0, "radios": 0})
        totals["trees"] += trees
        totals["required"] += required_trees(residents, residents_per_tree)
        totals["deficit"] += deficit
        totals["residents"] += residents
        totals["radios"] += 1
    return entries, comunas


def main() -> None:
    radio_features = json.loads(RADIOS.read_text(encoding="utf-8"))["features"]
    radios_metres, info = {}, {}
    for feature in radio_features:
        radio_id = feature["properties"]["id"]
        radios_metres[radio_id] = shapely.make_valid(project(shape(feature["geometry"])))
        info[radio_id] = (str(feature["properties"]["comuna"]), feature["properties"]["population"])

    lonlat, totals = read_tree_points(SOURCE)
    points = [TO_METRES.transform(lon, lat) for lon, lat in lonlat]
    densities, outside = radio_densities(points, radios_metres)
    if outside:
        print(f"Warning: {outside} trees fall outside every radio and are not counted.")

    radios = {}
    for radio_id, (comuna, residents) in info.items():
        entry = densities[radio_id]
        radios[radio_id] = (comuna, 0 if entry is None else entry["trees"], residents)
    entries, comunas = summarise(radios)

    keys = ("trees", "required", "deficit", "residents", "radios")
    city = {key: sum(item[key] for item in comunas.values()) for key in keys}
    output = {
        "parameters": {
            "residents_per_tree": RESIDENTS_PER_TREE,
            "small_population_below": SMALL_POPULATION,
            "tree_source": "arbolado-publico-lineal-2017-2018.csv via street_trees_radios.py",
        },
        "city": city,
        "comunas": {
            comuna: {**item, "deficit_share": round(item["deficit"] / item["required"], 4)}
            for comuna, item in sorted(comunas.items(), key=lambda pair: int(pair[0]))
        },
        "radios": entries,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"{totals['included']} trees counted in {city['radios']} radios; "
        f"citywide deficit {city['deficit']:,} trees for {city['residents']:,} residents."
    )


if __name__ == "__main__":
    main()
