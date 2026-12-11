"""Unmet need: people aged 65+ more than 500 m (straight line) from any climate
shelter or mapped inpatient facility.

For each census radio, the share of its area within the threshold of a facility
is computed exactly (buffers merged in a metric projection, intersected with the
radio polygon). Its 65+ count is split by that share, assuming residents are
spread evenly across the radio. Comunas are sums of their radios.

Run from data/:
    uv run python -m analysis.access
"""

import json
from pathlib import Path

import numpy as np
import pyproj
import shapely
from shapely.geometry import Point, shape
from shapely.ops import unary_union

REPO_DIR = Path(__file__).resolve().parents[2]
PUBLIC = REPO_DIR / "frontend" / "public"
RADIOS = PUBLIC / "radios.geojson"
SHELTERS = PUBLIC / "cool-spaces.geojson"
HOSPITALS = PUBLIC / "refes-hospitals.geojson"
ELDERLY = PUBLIC / "elderly-population-radios.json"
RADIO_OUTPUT = PUBLIC / "access-radios.json"
COMUNA_OUTPUT = PUBLIC / "access-comunas.json"

THRESHOLD_METRES = 500
WIDE_RADIO_METRES = 1000
EXPECTED_ELDERLY = 537_004
# Metric projection for Buenos Aires (UTM zone 21S), so distances are in metres.
TO_METRES = pyproj.Transformer.from_crs("EPSG:4326", "EPSG:32721", always_xy=True).transform


def project(geometry):
    return shapely.transform(
        geometry,
        lambda coords: np.column_stack(TO_METRES(coords[:, 0], coords[:, 1])),
    )


def served_shares(radios, facilities, threshold=THRESHOLD_METRES):
    """Share of each radio's area within `threshold` metres of any facility.

    `radios` maps id to a polygon in metres; `facilities` is a list of points in
    metres. A radio with no area gets None.
    """
    coverage = unary_union([point.buffer(threshold, quad_segs=16) for point in facilities]) if facilities else None
    shares = {}
    for radio_id, geometry in radios.items():
        area = geometry.area
        if area <= 0:
            shares[radio_id] = None
        elif coverage is None or not geometry.intersects(coverage):
            shares[radio_id] = 0.0
        else:
            shares[radio_id] = min(1.0, geometry.intersection(coverage).area / area)
    return shares


def wide(geometry, limit=WIDE_RADIO_METRES):
    minx, miny, maxx, maxy = geometry.bounds
    return ((maxx - minx) ** 2 + (maxy - miny) ** 2) ** 0.5 > limit


def points_in_metres(collection):
    return [project(shape(feature["geometry"])) for feature in collection["features"]]


def main() -> None:
    radio_features = json.loads(RADIOS.read_text(encoding="utf-8"))["features"]
    elderly = json.loads(ELDERLY.read_text(encoding="utf-8"))
    shelters = json.loads(SHELTERS.read_text(encoding="utf-8"))
    hospitals = json.loads(HOSPITALS.read_text(encoding="utf-8"))

    radios, comuna_of = {}, {}
    for feature in radio_features:
        radio_id = feature["properties"]["id"]
        radios[radio_id] = shapely.make_valid(project(shape(feature["geometry"])))
        comuna_of[radio_id] = int(feature["properties"]["comuna"])
    if set(radios) != set(elderly):
        raise ValueError("Radio ids differ between the boundary and count files")

    facilities = points_in_metres(shelters) + points_in_metres(hospitals)
    shares = served_shares(radios, facilities)

    radio_output, totals = {}, {}
    for radio_id in sorted(radios):
        share = shares[radio_id]
        count = elderly[radio_id]["elderly"]
        if share is None:
            unmet = None
        else:
            unmet = count * (1 - share)
            comuna = comuna_of[radio_id]
            totals.setdefault(comuna, [0, 0.0])
            totals[comuna][0] += count
            totals[comuna][1] += unmet
        radio_output[radio_id] = {
            "elderly": count,
            "served_share": None if share is None else round(share, 4),
            "unmet": None if unmet is None else round(unmet, 2),
            "wide": wide(radios[radio_id]),
        }

    city_elderly = sum(count for count, _ in totals.values())
    if city_elderly != EXPECTED_ELDERLY:
        raise ValueError(f"65+ total {city_elderly} != {EXPECTED_ELDERLY}")
    comuna_output = {
        str(comuna): {
            "elderly": count,
            "unmet": round(unmet, 1),
            "unmet_share": round(unmet / count * 100, 2),
        }
        for comuna, (count, unmet) in sorted(totals.items())
    }

    RADIO_OUTPUT.write_text(json.dumps(radio_output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    COMUNA_OUTPUT.write_text(json.dumps(comuna_output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    unmet_city = sum(item["unmet"] for item in comuna_output.values())
    print(
        f"{len(facilities)} facilities; {round(unmet_city):,} of {city_elderly:,} people aged 65+ "
        f"are more than {THRESHOLD_METRES} m from one (straight line)"
    )


if __name__ == "__main__":
    main()
