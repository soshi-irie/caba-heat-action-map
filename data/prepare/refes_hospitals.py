import csv
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[1]
SOURCE = DATA_DIR / "static" / "refes-2019-08.csv"
OUTPUT = DATA_DIR.parent / "frontend" / "public" / "refes-hospitals.geojson"
COMUNAS_SOURCE = DATA_DIR.parent / "frontend" / "public" / "comunas.json"
CABA_PROVINCE_IDS = {"2", "02"}
INPATIENT_TYPOLOGIES = {
    "Alto riesgo con terapia intensiva",
    "Alto riesgo con terapia intensiva especializada",
    "Mediano riesgo con internación con cuidados especiales",
    "Bajo riesgo con internación simple",
}
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "heatwave-refes-geocoder/0.1"
# lon_left, lat_top, lon_right, lat_bottom
CABA_VIEWBOX = "-58.5315,-34.5265,-58.3356,-34.7054"
REQUEST_INTERVAL_SECONDS = 1.1


def clean_address(domicilio: str) -> str:
    address = re.sub(r"\(.*?\)", "", domicilio)
    address = re.sub(r"\s+(P\.?\s?B\.?|PB|Piso|piso|\d+°?\s*(P|piso)).*$", "", address)
    address = re.sub(r"\s+", " ", address).strip(" ,\"")
    return address


def read_inpatient_hospitals(source: Path) -> list[dict[str, str]]:
    with source.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        required = {
            "establecimiento_nombre",
            "provincia_id",
            "tipologia",
            "domicilio",
        }
        if reader.fieldnames is None or not required.issubset(reader.fieldnames):
            raise ValueError(f"{source}: missing required CSV columns")
        return [
            row
            for row in reader
            if row["provincia_id"].strip() in CABA_PROVINCE_IDS
            and row["tipologia"] in INPATIENT_TYPOLOGIES
        ]


def geocode(address: str) -> tuple[float, float] | None:
    query = urllib.parse.urlencode(
        {
            "q": f"{address}, Ciudad Autónoma de Buenos Aires, Argentina",
            "format": "json",
            "limit": 1,
            "countrycodes": "ar",
            "viewbox": CABA_VIEWBOX,
            "bounded": 1,
        }
    )
    request = urllib.request.Request(
        f"{NOMINATIM_URL}?{query}", headers={"User-Agent": USER_AGENT}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        results = json.load(response)
    if not results:
        return None
    return float(results[0]["lat"]), float(results[0]["lon"])


def point_in_ring(lon: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def find_comuna(lon: float, lat: float, comunas: dict) -> int | None:
    for feature in comunas["features"]:
        geometry = feature["geometry"]
        polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
        for polygon in polygons:
            if point_in_ring(lon, lat, polygon[0]) and not any(
                point_in_ring(lon, lat, hole) for hole in polygon[1:]
            ):
                return int(feature["properties"]["comuna"])
    return None


def create_hospital_coordinates(source: Path, output: Path) -> None:
    hospitals = read_inpatient_hospitals(source)
    comunas = json.loads(COMUNAS_SOURCE.read_text(encoding="utf-8"))
    features = []
    failed = []
    for index, hospital in enumerate(hospitals):
        if index:
            time.sleep(REQUEST_INTERVAL_SECONDS)
        address = clean_address(hospital["domicilio"])
        coordinates = geocode(address) if address else None
        comuna = None
        if coordinates is not None:
            lat, lon = coordinates
            comuna = find_comuna(lon, lat, comunas)
        if comuna is None:
            failed.append((hospital["establecimiento_nombre"], hospital["domicilio"]))
            continue
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {
                    "id": int(hospital["establecimiento_id"]),
                    "nombre": hospital["establecimiento_nombre"].strip(),
                    "tipo": hospital["tipologia"],
                    "dirreccion": hospital["domicilio"].strip(),
                    "comuna": comuna,
                },
            }
        )

    output.parent.mkdir(parents=True, exist_ok=True)
    collection = {"type": "FeatureCollection", "features": features}
    output.write_text(json.dumps(collection, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(features)} of {len(hospitals)} hospitals -> {output}")
    for name, domicilio in failed:
        print(f"Skipped (no geocode or comuna): {name} | {domicilio}")



if __name__ == "__main__":
    create_hospital_coordinates(SOURCE, OUTPUT)
