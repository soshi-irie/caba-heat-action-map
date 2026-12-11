import argparse
import io
import json
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

import shapefile
import shapely
from shapely.geometry import mapping, shape
from shapely.strtree import STRtree
from shapely.validation import make_valid

DATA_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = DATA_DIR.parent
DEFAULT_SOURCE = (
    REPO_DIR / "local" / "data-to-be-verified" / "radios-censales-2022-argentina.zip"
)
COMUNAS = REPO_DIR / "frontend" / "public" / "comunas.json"
OUTPUT = REPO_DIR / "frontend" / "public" / "radios.geojson"
SHAPEFILE_STEM = "radios-censales-2022"
CABA_PROVINCE = "02"
EXPECTED_RADIOS = 3820
EXPECTED_POPULATION = 3_095_454
# About 5 m in degrees at Buenos Aires latitude.
SIMPLIFY_TOLERANCE_DEGREES = 0.00005
COORDINATE_GRID_DEGREES = 0.00001


def read_caba_radios(source: Path) -> list[dict]:
    """Return CABA radios from the national shapefile, with raw geometries."""
    with zipfile.ZipFile(source) as archive:
        parts = {
            suffix: io.BytesIO(archive.read(f"{SHAPEFILE_STEM}.{suffix}"))
            for suffix in ("shp", "shx", "dbf")
        }
    reader = shapefile.Reader(**parts)
    fields = [field[0] for field in reader.fields[1:]]
    radios = []
    for shape_record in reader.iterShapeRecords():
        record = dict(zip(fields, shape_record.record))
        if str(record["cod_prov"]) != CABA_PROVINCE:
            continue
        radios.append(
            {
                "id": record["codigo"],
                "department": record["cod_dep"],
                "population": int(record["POB_TOT_P"]),
                "geometry": shape(shape_record.shape.__geo_interface__),
            }
        )
    return radios


def read_comunas(path: Path) -> list[tuple[int, shapely.Geometry]]:
    with path.open(encoding="utf-8") as file:
        collection = json.load(file)
    return [
        (int(feature["properties"]["comuna"]), make_valid(shape(feature["geometry"])))
        for feature in collection["features"]
    ]


def assign_comunas(radios: list[dict], comunas: list[tuple[int, shapely.Geometry]]):
    """Assign each radio a comuna by its representative point, and cross-check it
    against the census department code. Returns the problems found."""
    tree = STRtree([geometry for _, geometry in comunas])
    unmatched, by_department = [], defaultdict(Counter)
    for radio in radios:
        point = radio["geometry"].representative_point()
        matches = [i for i in tree.query(point, predicate="intersects")]
        if len(matches) != 1:
            radio["comuna"] = None
            unmatched.append(radio["id"])
            continue
        radio["comuna"] = comunas[matches[0]][0]
        by_department[radio["department"]][radio["comuna"]] += 1

    department_to_comuna, disagreements = {}, []
    for department, counts in by_department.items():
        department_to_comuna[department] = counts.most_common(1)[0][0]
    for radio in radios:
        expected = department_to_comuna.get(radio["department"])
        if radio["comuna"] is not None and radio["comuna"] != expected:
            disagreements.append(radio["id"])
    return unmatched, disagreements, department_to_comuna


def simplify(radios: list[dict]) -> None:
    geometries = shapely.make_valid([radio["geometry"] for radio in radios])
    try:
        # Keeps shared borders between neighbouring radios identical.
        simplified = shapely.coverage_simplify(geometries, SIMPLIFY_TOLERANCE_DEGREES)
    except shapely.errors.GEOSException:
        simplified = shapely.simplify(geometries, SIMPLIFY_TOLERANCE_DEGREES)
    simplified = shapely.set_precision(simplified, COORDINATE_GRID_DEGREES)
    for radio, geometry in zip(radios, simplified):
        radio["geometry"] = geometry


def create_radio_geojson(source: Path, comunas_path: Path = COMUNAS):
    radios = read_caba_radios(source)
    if len(radios) != EXPECTED_RADIOS:
        raise ValueError(f"Expected {EXPECTED_RADIOS} CABA radios, found {len(radios)}")
    if len({radio["id"] for radio in radios}) != len(radios):
        raise ValueError("Duplicate radio codes")
    population = sum(radio["population"] for radio in radios)
    if population != EXPECTED_POPULATION:
        raise ValueError(f"Population {population} != {EXPECTED_POPULATION}")

    unmatched, disagreements, department_map = assign_comunas(
        radios, read_comunas(comunas_path)
    )
    if unmatched or disagreements:
        raise ValueError(
            f"{len(unmatched)} radios without a unique comuna "
            f"({unmatched[:5]}), {len(disagreements)} disagree with their "
            f"department code ({disagreements[:5]})"
        )

    simplify(radios)
    invalid = [radio["id"] for radio in radios if radio["geometry"].is_empty]
    if invalid:
        raise ValueError(f"Simplification emptied radios: {invalid[:5]}")

    features = [
        {
            "type": "Feature",
            "properties": {
                "id": radio["id"],
                "comuna": radio["comuna"],
                "population": radio["population"],
            },
            "geometry": mapping(radio["geometry"]),
        }
        for radio in sorted(radios, key=lambda radio: radio["id"])
    ]
    report = {
        "radios": len(radios),
        "population": population,
        "department_to_comuna": dict(sorted(department_map.items())),
    }
    return {"type": "FeatureCollection", "features": features}, report


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare CABA census radios.")
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    args = parser.parse_args()

    collection, report = create_radio_geojson(args.source)
    with OUTPUT.open("w", encoding="utf-8") as file:
        json.dump(
            collection, file, ensure_ascii=False, separators=(",", ":"), allow_nan=False
        )
        file.write("\n")
    print(
        f"Wrote {report['radios']} radios ({report['population']:,} people) to "
        f"{OUTPUT} ({OUTPUT.stat().st_size / 1e6:.2f} MB)"
    )
    print(f"Department -> comuna: {report['department_to_comuna']}")


if __name__ == "__main__":
    main()
