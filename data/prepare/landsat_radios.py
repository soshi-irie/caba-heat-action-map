"""Landsat 8-9 summer 2022-23 surface temperature and NDVI per census radio.

Follows the method documented in DATA_SOURCES.md: clear observations are masked
with QA_PIXEL / QA_RADSAT, averaged per pixel, then averaged per zone. The same
code is run for comunas so the result can be checked against the values already
used by the app.
"""

import argparse
import json
from pathlib import Path

import numpy as np
import planetary_computer
import pyproj
import rasterio
import shapely
from pystac_client import Client
from rasterio.features import rasterize
from rasterio.windows import Window
from shapely.geometry import shape

REPO_DIR = Path(__file__).resolve().parents[2]
PUBLIC = REPO_DIR / "frontend" / "public"
RADIOS = PUBLIC / "radios.geojson"
COMUNAS = PUBLIC / "comunas.json"
TEMPERATURE_COMUNAS = PUBLIC / "surface-temperature.json"
VEGETATION_COMUNAS = PUBLIC / "vegetation.json"
TEMPERATURE_RADIOS = PUBLIC / "surface-temperature-radios.json"
VEGETATION_RADIOS = PUBLIC / "vegetation-radios.json"

STAC_URL = "https://planetarycomputer.microsoft.com/api/stac/v1"
COLLECTION = "landsat-c2-l2"
PERIOD = "2022-12-01/2023-02-28"
MAX_SCENE_CLOUD_COVER = 50

# QA_PIXEL: fill, dilated cloud, cirrus, cloud, cloud shadow, snow, water.
QA_PIXEL_REJECT = sum(1 << bit for bit in (0, 1, 2, 3, 4, 5, 7))
# QA_RADSAT: terrain occlusion, and saturation of band 4 (red) and 5 (NIR).
QA_RADSAT_OCCLUSION = 1 << 11
QA_RADSAT_RED_NIR_SATURATED = (1 << 3) | (1 << 4)

TEMPERATURE_SCALE, TEMPERATURE_OFFSET_K = 0.00341802, 149.0
REFLECTANCE_SCALE, REFLECTANCE_OFFSET = 2.75e-05, -0.2
KELVIN = 273.15

# Allowed difference between this pipeline's comuna values and the ones the app uses.
TOLERANCE = {"mean_temperature": 0.05, "mean_ndvi": 0.005, "coverage": 0.02}


def clear_mask(qa_pixel: np.ndarray, qa_radsat: np.ndarray) -> np.ndarray:
    return ((qa_pixel & QA_PIXEL_REJECT) == 0) & ((qa_radsat & QA_RADSAT_OCCLUSION) == 0)


def temperature_celsius(lwir_dn: np.ndarray, clear: np.ndarray):
    """Surface temperature in degrees Celsius and its validity mask."""
    valid = clear & (lwir_dn > 0)
    values = lwir_dn.astype("float64") * TEMPERATURE_SCALE + TEMPERATURE_OFFSET_K - KELVIN
    return values, valid


def ndvi(red_dn, nir_dn, qa_radsat, clear):
    """NDVI from scaled surface reflectance, excluding saturated red or NIR."""
    red = red_dn.astype("float64") * REFLECTANCE_SCALE + REFLECTANCE_OFFSET
    nir = nir_dn.astype("float64") * REFLECTANCE_SCALE + REFLECTANCE_OFFSET
    total = nir + red
    valid = (
        clear
        & (red_dn > 0)
        & (nir_dn > 0)
        & ((qa_radsat & QA_RADSAT_RED_NIR_SATURATED) == 0)
        & (total > 0)
    )
    values = np.divide(nir - red, total, out=np.zeros_like(total), where=total > 0)
    return values, valid


class Accumulator:
    """Sum and count of valid observations per pixel across scenes."""

    def __init__(self, shape):
        self.total = np.zeros(shape, dtype="float64")
        self.count = np.zeros(shape, dtype="int32")

    def add(self, values, valid):
        self.total[valid] += values[valid]
        self.count[valid] += 1

    def pixel_means(self):
        return np.divide(
            self.total, self.count, out=np.zeros_like(self.total), where=self.count > 0
        )


def zonal_stats(accumulator: Accumulator, labels: np.ndarray, zones: int) -> dict:
    """Per-zone mean of pixel means, coverage and mean observation count.

    Coverage is the share of all grid cells in the zone (water included) with at
    least one valid observation; the other two use covered cells only.
    """
    flat = labels.ravel()
    count = accumulator.count.ravel()
    covered = count > 0
    cells = np.bincount(flat, minlength=zones + 1)
    covered_cells = np.bincount(flat[covered], minlength=zones + 1)
    pixel_mean_sum = np.bincount(
        flat[covered], weights=accumulator.pixel_means().ravel()[covered], minlength=zones + 1
    )
    observation_sum = np.bincount(
        flat[covered], weights=count[covered], minlength=zones + 1
    )
    stats = {}
    for zone in range(1, zones + 1):
        if cells[zone] == 0:
            stats[zone] = None
            continue
        has_data = covered_cells[zone] > 0
        stats[zone] = {
            "mean": float(pixel_mean_sum[zone] / covered_cells[zone]) if has_data else None,
            "coverage": float(covered_cells[zone] / cells[zone]),
            "mean_observations": (
                float(observation_sum[zone] / covered_cells[zone]) if has_data else None
            ),
            "cells": int(cells[zone]),
        }
    return stats


def find_scenes(bounds):
    catalog = Client.open(STAC_URL, modifier=planetary_computer.sign_inplace)
    items = catalog.search(
        collections=[COLLECTION],
        bbox=bounds,
        datetime=PERIOD,
        query={
            "landsat:collection_category": {"eq": "T1"},
            "eo:cloud_cover": {"lte": MAX_SCENE_CLOUD_COVER},
        },
    ).item_collection()
    return sorted(items, key=lambda item: item.datetime)


def read_scene(item, bounds, expected_grid=None):
    """Read the QA, thermal, red and NIR windows covering `bounds` for one scene."""
    with rasterio.open(item.assets["lwir11"].href) as reference:
        crs = reference.crs
        window_bounds = pyproj.Transformer.from_crs(
            "EPSG:4326", crs, always_xy=True
        ).transform_bounds(*bounds)
        col_off, row_off, width, height = rasterio.windows.from_bounds(
            *window_bounds, transform=reference.transform
        ).flatten()
        window = Window(
            int(np.floor(col_off)) - 1,
            int(np.floor(row_off)) - 1,
            int(np.ceil(width)) + 3,
            int(np.ceil(height)) + 3,
        )
        grid = (reference.window_transform(window), window.height, window.width, crs.to_string())
    if expected_grid is not None and grid != expected_grid:
        raise ValueError(f"{item.id}: pixel grid differs from the first scene")

    bands = {}
    for name in ("qa_pixel", "qa_radsat", "lwir11", "red", "nir08"):
        # Pixels outside the scene stay invalid: QA_PIXEL fill bit set, others 0.
        full = np.full(
            (window.height, window.width), 1 if name == "qa_pixel" else 0, dtype="uint16"
        )
        with rasterio.open(item.assets[name].href) as source:
            available = window.intersection(Window(0, 0, source.width, source.height))
            data = source.read(1, window=available)
        row = int(available.row_off - window.row_off)
        col = int(available.col_off - window.col_off)
        full[row : row + data.shape[0], col : col + data.shape[1]] = data
        bands[name] = full
    return bands, grid


def zone_labels(features, grid):
    """Raster of 1-based zone ids on the scene grid (cell centre inside polygon)."""
    transform, height, width, crs = grid
    to_scene_crs = pyproj.Transformer.from_crs("EPSG:4326", crs, always_xy=True)
    shapes = [
        (
            shapely.transform(
                geometry,
                lambda coords: np.column_stack(
                    to_scene_crs.transform(coords[:, 0], coords[:, 1])
                ),
            ),
            index,
        )
        for index, geometry in enumerate(features, start=1)
    ]
    return rasterize(shapes, out_shape=(height, width), transform=transform, fill=0, dtype="int32")


def compare_with_reference(computed: dict, reference: dict, key: str, tolerance: float):
    """Rows of (comuna, computed, reference, difference) and the comunas out of tolerance."""
    rows, failures = [], []
    for comuna in sorted(reference, key=int):
        expected = reference[comuna][key]
        value = computed[int(comuna)]["mean"]
        difference = value - expected["mean"]
        rows.append((int(comuna), value, expected["mean"], difference))
        coverage_difference = computed[int(comuna)]["coverage"] - expected["coverage"]
        if abs(difference) > tolerance or abs(coverage_difference) > TOLERANCE["coverage"]:
            failures.append(int(comuna))
    return rows, failures


def round_stats(stats: dict, ids: list[str]) -> dict:
    output = {}
    for zone, radio_id in enumerate(ids, start=1):
        entry = stats[zone]
        output[radio_id] = {
            "mean": None if entry["mean"] is None else round(entry["mean"], 3),
            "coverage": round(entry["coverage"], 4),
            "mean_observations": (
                None if entry["mean_observations"] is None else round(entry["mean_observations"], 2)
            ),
            "cells": entry["cells"],
        }
    return output


def main() -> None:
    argparse.ArgumentParser(description=__doc__).parse_args()

    radios = json.loads(RADIOS.read_text(encoding="utf-8"))["features"]
    radio_ids = [feature["properties"]["id"] for feature in radios]
    radio_shapes = [shape(feature["geometry"]) for feature in radios]
    comunas = json.loads(COMUNAS.read_text(encoding="utf-8"))["features"]
    comuna_numbers = [int(feature["properties"]["comuna"]) for feature in comunas]
    if comuna_numbers != list(range(1, 16)):
        order = np.argsort(comuna_numbers)
        comunas = [comunas[i] for i in order]
    comuna_shapes = [shape(feature["geometry"]) for feature in comunas]

    bounds = (
        min(g.bounds[0] for g in radio_shapes), min(g.bounds[1] for g in radio_shapes),
        max(g.bounds[2] for g in radio_shapes), max(g.bounds[3] for g in radio_shapes),
    )
    scenes = find_scenes(bounds)
    recorded = {scene["id"] for scene in json.loads(TEMPERATURE_COMUNAS.read_text())["scenes"]}
    found = {item.id for item in scenes}
    if found != recorded:
        raise ValueError(
            f"Scene set differs from the one behind the app's comuna values: "
            f"only found {sorted(found - recorded)}, only recorded {sorted(recorded - found)}"
        )
    print(f"{len(scenes)} scenes: {[item.id for item in scenes]}")

    grid = None
    temperature = vegetation = None
    for item in scenes:
        bands, grid = read_scene(item, bounds, grid)
        if temperature is None:
            temperature = Accumulator(bands["qa_pixel"].shape)
            vegetation = Accumulator(bands["qa_pixel"].shape)
        clear = clear_mask(bands["qa_pixel"], bands["qa_radsat"])
        temperature.add(*temperature_celsius(bands["lwir11"], clear))
        vegetation.add(*ndvi(bands["red"], bands["nir08"], bands["qa_radsat"], clear))
        print(f"  {item.id}: {clear.mean():.0%} clear pixels in window")

    radio_labels = zone_labels(radio_shapes, grid)
    comuna_labels = zone_labels(comuna_shapes, grid)

    failures = {}
    for name, accumulator, reference_path, key, tolerance in (
        ("surface temperature (°C)", temperature, TEMPERATURE_COMUNAS, "surface_temperature_c", TOLERANCE["mean_temperature"]),
        ("NDVI", vegetation, VEGETATION_COMUNAS, "ndvi", TOLERANCE["mean_ndvi"]),
    ):
        computed = zonal_stats(accumulator, comuna_labels, len(comuna_shapes))
        reference = json.loads(reference_path.read_text())["comunas"]
        rows, bad = compare_with_reference(computed, reference, key, tolerance)
        print(f"\nComuna check, {name}: computed vs app value")
        for comuna, value, expected, difference in rows:
            print(f"  {comuna:>2}  {value:8.3f}  {expected:8.3f}  {difference:+.3f}")
        failures[name] = bad
    if any(failures.values()):
        raise ValueError(f"Comuna values differ from the app's beyond tolerance: {failures}")

    for accumulator, output in ((temperature, TEMPERATURE_RADIOS), (vegetation, VEGETATION_RADIOS)):
        values = round_stats(zonal_stats(accumulator, radio_labels, len(radio_shapes)), radio_ids)
        output.write_text(json.dumps(values, separators=(",", ":")) + "\n", encoding="utf-8")
        means = sorted(v["mean"] for v in values.values() if v["mean"] is not None)
        low = sum(v["coverage"] < 0.5 for v in values.values())
        print(
            f"\nWrote {len(values)} radios to {output} ({output.stat().st_size / 1e3:.0f} KB): "
            f"{len(means)} with data, mean range {means[0]}-{means[-1]}, "
            f"5th-95th percentile {means[len(means) // 20]}-{means[len(means) * 19 // 20]}, "
            f"{low} with coverage under 50%"
        )


if __name__ == "__main__":
    main()
