import csv
import json
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[1]
SOURCE = DATA_DIR / "static" / "refugios-climaticos.csv"
OUTPUT = DATA_DIR.parent / "frontend" / "public" / "cool-spaces.geojson"
VALID_COMUNAS = {str(n) for n in range(1, 16)}
VALID_CONFIDENCE_LEVELS = {"alta", "media", "revisar", "estimado"}


def create_cool_space_coordinates(source: Path, output: Path) -> None:
    with source.open(encoding="utf-8", newline="") as file:
        reader = csv.DictReader(file)
        required = {
            "comuna",
            "barrio",
            "nombre",
            "direccion",
            "lat",
            "lon",
            "confianza",
            "nota",
        }
        if reader.fieldnames is None or not required.issubset(reader.fieldnames):
            raise ValueError(f"{source}: missing required CSV columns")

        features = []
        for line, row in enumerate(reader, start=2):
            comuna = row["comuna"].strip()
            if comuna not in VALID_COMUNAS:
                raise ValueError(f"Line {line}: invalid comuna {comuna!r}")
            confianza = row["confianza"].strip()
            if confianza not in VALID_CONFIDENCE_LEVELS:
                raise ValueError(f"Line {line}: invalid confianza {confianza!r}")
            try:
                lat = float(row["lat"])
                lon = float(row["lon"])
            except (TypeError, ValueError) as error:
                raise ValueError(f"Line {line}: invalid coordinates") from error

            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [lon, lat]},
                    "properties": {
                        "id": line - 1,
                        "nombre": row["nombre"].strip(),
                        "direccion": row["direccion"].strip(),
                        "barrio": row["barrio"].strip(),
                        "comuna": int(comuna),
                        "confianza": confianza,
                        "nota": row["nota"].strip(),
                    },
                }
            )

    output.parent.mkdir(parents=True, exist_ok=True)
    collection = {"type": "FeatureCollection", "features": features}
    output.write_text(
        json.dumps(collection, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Wrote {len(features)} cool spaces -> {output}")


if __name__ == "__main__":
    create_cool_space_coordinates(SOURCE, OUTPUT)
