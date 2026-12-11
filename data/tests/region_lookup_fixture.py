"""Reference answers for the browser-side region lookup (frontend/app/regions.ts).

Random points over the city's bounding box, each labelled with the census radio
and the comuna that contain it according to Shapely. The frontend test checks its
own point-in-polygon code against these, so a bug cannot hide behind a matching
bug in the test. Points close to a boundary are dropped: float rounding may
legitimately differ there.

Run from data/:
    uv run python -m tests.region_lookup_fixture
"""

import json
import random
from pathlib import Path

from shapely.geometry import Point, shape
from shapely.strtree import STRtree

REPO_DIR = Path(__file__).resolve().parents[2]
PUBLIC = REPO_DIR / "frontend" / "public"
OUTPUT = REPO_DIR / "frontend" / "tests" / "fixtures" / "region-lookup.json"
SEED = 20261210
POINTS = 1500
MARGIN_DEGREES = 0.01
# Closer than about 1 cm to a boundary.
BOUNDARY_TOLERANCE = 1e-7


def load(name):
    features = json.loads((PUBLIC / name).read_text(encoding="utf-8"))["features"]
    return features, [shape(feature["geometry"]) for feature in features]


def containing(point, tree, geometries):
    """Indices of geometries containing the point, or None if it is near a boundary."""
    for i in tree.query(point.buffer(BOUNDARY_TOLERANCE)):
        if geometries[i].boundary.distance(point) < BOUNDARY_TOLERANCE:
            return None
    return [int(i) for i in tree.query(point, predicate="within")]


def main():
    radio_features, radios = load("radios.geojson")
    comuna_features, comunas = load("comunas.json")
    radio_tree, comuna_tree = STRtree(radios), STRtree(comunas)
    min_lng, min_lat, max_lng, max_lat = (
        min(g.bounds[0] for g in comunas) - MARGIN_DEGREES,
        min(g.bounds[1] for g in comunas) - MARGIN_DEGREES,
        max(g.bounds[2] for g in comunas) + MARGIN_DEGREES,
        max(g.bounds[3] for g in comunas) + MARGIN_DEGREES,
    )

    rng = random.Random(SEED)
    points = []
    while len(points) < POINTS:
        lng, lat = rng.uniform(min_lng, max_lng), rng.uniform(min_lat, max_lat)
        point = Point(lng, lat)
        in_radios = containing(point, radio_tree, radios)
        in_comunas = containing(point, comuna_tree, comunas)
        if in_radios is None or in_comunas is None or len(in_radios) > 1 or len(in_comunas) > 1:
            continue
        points.append(
            {
                "lng": lng,
                "lat": lat,
                "radio": radio_features[in_radios[0]]["properties"]["id"] if in_radios else None,
                "comuna": int(comuna_features[in_comunas[0]]["properties"]["comuna"])
                if in_comunas
                else None,
            }
        )

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps({"seed": SEED, "points": points}, separators=(",", ":")) + "\n")
    outside = sum(p["comuna"] is None for p in points)
    gaps = sum(p["comuna"] is not None and p["radio"] is None for p in points)
    print(
        f"Wrote {len(points)} points to {OUTPUT}: {outside} outside every comuna, "
        f"{gaps} inside a comuna but in no radio"
    )


if __name__ == "__main__":
    main()
