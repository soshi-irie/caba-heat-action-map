"""Shelter gap planner: the fewest new sites that bring a target share of a comuna's
65+ residents within 500 m (straight line) of a facility.

Demand is a 100 m grid of points inside each census radio; each radio's 65+ count is
split evenly over its points. Existing climate shelters and mapped hospitals are
fixed and count citywide. New sites can only be placed inside public green spaces
(parks, plazas) of the target comuna, sampled on a 250 m grid. The minimum is found
exactly with a mixed-integer program (scipy.optimize.milp, HiGHS), not a greedy
estimate.

The minimum holds for the stated candidate set and grid only. It is not a siting
recommendation: which park suits a shelter is a human decision.

Run from data/:
    uv run python -m analysis.planner
"""

import json
import math
from pathlib import Path

import numpy as np
import pyproj
import shapely
from scipy.optimize import Bounds, LinearConstraint, milp
from shapely.geometry import shape

from analysis import access

DATA_DIR = Path(__file__).resolve().parents[1]
PUBLIC = DATA_DIR.parent / "frontend" / "public"
RADIOS = PUBLIC / "radios.geojson"
ELDERLY = PUBLIC / "elderly-population-radios.json"
PARKS = DATA_DIR / "static" / "espacio_verde_publico.geojson"
SHELTERS = PUBLIC / "cool-spaces.geojson"
HOSPITALS = PUBLIC / "refes-hospitals.geojson"
ACCESS_COMUNAS = PUBLIC / "access-comunas.json"
OUTPUT = DATA_DIR / "output" / "planner-comunas.json"

RADIUS_METRES = access.THRESHOLD_METRES
GRID_SPACING_METRES = 100
CANDIDATE_SPACING_METRES = 250
TO_LONLAT = pyproj.Transformer.from_crs("EPSG:32721", "EPSG:4326", always_xy=True)
TARGETS = [round(0.50 + 0.05 * step, 2) for step in range(10)]
TOLERANCE = 1e-9
RECONCILIATION_POINTS = 1.0


def grid_points(polygon, spacing=GRID_SPACING_METRES):
    """Centres of a regular grid inside `polygon` (metres); one representative point if none."""
    minx, miny, maxx, maxy = polygon.bounds
    xs = np.arange(minx + spacing / 2, maxx, spacing)
    ys = np.arange(miny + spacing / 2, maxy, spacing)
    gx, gy = np.meshgrid(xs, ys)
    gx, gy = gx.ravel(), gy.ravel()
    inside = shapely.contains_xy(polygon, gx, gy)
    if inside.any():
        return np.column_stack([gx[inside], gy[inside]])
    point = polygon.representative_point()
    return np.array([[point.x, point.y]])


def within(points, sites, radius):
    """Boolean matrix: point i is within `radius` of site j."""
    if len(sites) == 0:
        return np.zeros((len(points), 0), dtype=bool)
    dx = points[:, None, 0] - sites[None, :, 0]
    dy = points[:, None, 1] - sites[None, :, 1]
    return np.hypot(dx, dy) <= radius


def served(points, sites, radius):
    """Boolean per point: within `radius` of at least one site."""
    return within(points, sites, radius).any(axis=1)


def min_new_sites(demand_xy, weights, existing_xy, candidate_xy, target_share, radius=RADIUS_METRES):
    """Fewest candidate sites so that at least `target_share` of the weight is served.

    A demand point is served if it is within `radius` of an existing facility or of a
    chosen candidate. Returns a dict with `status` ("optimal", "already_met" or
    "unreachable"), the chosen candidate indices in `sites`, and served shares.
    """
    demand_xy = np.asarray(demand_xy, dtype=float).reshape(-1, 2)
    weights = np.asarray(weights, dtype=float)
    existing_xy = np.asarray(existing_xy, dtype=float).reshape(-1, 2)
    candidate_xy = np.asarray(candidate_xy, dtype=float).reshape(-1, 2)

    total = weights.sum()
    needed = target_share * total - TOLERANCE
    already = served(demand_xy, existing_xy, radius)
    baseline = weights[already].sum()
    reach = within(demand_xy, candidate_xy, radius)
    reachable = weights[already | reach.any(axis=1)].sum()
    result = {
        "target": target_share,
        "baseline_share": baseline / total,
        "max_share": reachable / total,
        "total": total,
        "baseline": baseline,
        "served": baseline,
        "steps": [],
    }

    if baseline >= needed:
        return {**result, "status": "already_met", "sites": [], "achieved_share": baseline / total}
    if reachable < needed:
        return {**result, "status": "unreachable", "sites": [], "achieved_share": None}

    # Points served only through candidates, grouped by which candidates reach them.
    groups = {}
    for index in np.flatnonzero(~already & reach.any(axis=1)):
        signature = tuple(np.flatnonzero(reach[index]))
        groups[signature] = groups.get(signature, 0.0) + weights[index]
    signatures = list(groups)
    group_weights = np.array([groups[s] for s in signatures])

    candidates, group_count = candidate_xy.shape[0], len(signatures)
    cost = np.concatenate([np.ones(candidates), np.zeros(group_count)])
    matrix = np.zeros((group_count + 1, candidates + group_count))
    for g, signature in enumerate(signatures):
        matrix[g, candidates + g] = 1.0
        matrix[g, list(signature)] = -1.0
    matrix[group_count, candidates:] = group_weights
    lower = np.concatenate([np.full(group_count, -np.inf), [needed - baseline]])
    upper = np.concatenate([np.zeros(group_count), [np.inf]])

    solution = milp(
        cost,
        constraints=LinearConstraint(matrix, lower, upper),
        integrality=np.ones(candidates + group_count),
        bounds=Bounds(0, 1),
    )
    if solution.status != 0:
        raise RuntimeError(f"MILP did not solve to optimality: {solution.message}")

    sites = [int(j) for j in np.flatnonzero(solution.x[:candidates] > 0.5)]
    covered = served(demand_xy, np.vstack([existing_xy, candidate_xy[sites]]), radius)
    achieved = weights[covered].sum() / total
    if achieved < target_share - 1e-6:
        raise RuntimeError(f"Chosen sites reach {achieved:.4f}, below target {target_share}")

    # Sites added in the order given: each step counts only people not already served.
    steps = []
    served_so_far = already.copy()
    for j in sites:
        reached = within(demand_xy, candidate_xy[[j]], radius)[:, 0] & ~served_so_far
        steps.append({"candidate": j, "people_newly_served": weights[reached].sum()})
        served_so_far |= reached
    return {
        **result,
        "status": "optimal",
        "sites": sites,
        "achieved_share": achieved,
        "served": weights[covered].sum(),
        "steps": steps,
    }


def load_inputs():
    radio_features = json.loads(RADIOS.read_text(encoding="utf-8"))["features"]
    elderly = json.loads(ELDERLY.read_text(encoding="utf-8"))
    shelters = json.loads(SHELTERS.read_text(encoding="utf-8"))
    hospitals = json.loads(HOSPITALS.read_text(encoding="utf-8"))
    parks = json.loads(PARKS.read_text(encoding="utf-8"))

    demand_xy, demand_weights, demand_comuna = [], [], []
    for feature in radio_features:
        radio_id = feature["properties"]["id"]
        polygon = shapely.make_valid(access.project(shape(feature["geometry"])))
        if polygon.area <= 0:
            raise ValueError(f"Radio {radio_id} has no area")
        points = grid_points(polygon)
        demand_xy.append(points)
        demand_weights.append(np.full(len(points), elderly[radio_id]["elderly"] / len(points)))
        demand_comuna.append(np.full(len(points), int(feature["properties"]["comuna"])))

    existing = access.points_in_metres(shelters) + access.points_in_metres(hospitals)

    candidate_xy, candidate_comuna, candidate_park = [], [], []
    for feature in parks["features"]:
        properties = feature["properties"]
        if properties["comuna"] is None:
            raise ValueError(f"Green space {properties['id']} has no comuna")
        polygon = shapely.make_valid(access.project(shape(feature["geometry"])))
        if polygon.area <= 0:
            continue
        points = grid_points(polygon, CANDIDATE_SPACING_METRES)
        candidate_xy.append(points)
        candidate_comuna.extend([int(properties["comuna"])] * len(points))
        candidate_park.extend([properties] * len(points))

    return (
        np.vstack(demand_xy),
        np.concatenate(demand_weights),
        np.concatenate(demand_comuna),
        np.array([[p.x, p.y] for p in existing]),
        np.vstack(candidate_xy),
        np.array(candidate_comuna),
        candidate_park,
    )


def site_details(park, xy):
    lon, lat = TO_LONLAT.transform(xy[0], xy[1])
    return {
        "park_id": park["id"],
        "nombre": park["nombre"] or park["nom_mapa"],
        "barrio": park["barrio"],
        "lon": round(lon, 6),
        "lat": round(lat, 6),
    }


def main() -> None:
    demand_xy, weights, comuna_of, existing_xy, candidate_xy, candidate_comuna, candidate_park = load_inputs()
    access_comunas = json.loads(ACCESS_COMUNAS.read_text(encoding="utf-8"))

    comunas = {}
    for comuna in range(1, 16):
        mask = comuna_of == comuna
        candidate_mask = candidate_comuna == comuna
        sites_xy = candidate_xy[candidate_mask]
        sites_park = [park for park, keep in zip(candidate_park, candidate_mask) if keep]
        elderly = round(weights[mask].sum())

        targets = {}
        for target in TARGETS:
            plan = min_new_sites(demand_xy[mask], weights[mask], existing_xy, sites_xy, target)
            steps = {step["candidate"]: step["people_newly_served"] for step in plan["steps"]}
            targets[f"{target:.2f}"] = {
                "status": plan["status"],
                "people": {
                    "aged_65_plus": elderly,
                    "required": math.ceil(target * elderly - 1e-6),
                    "served_now": round(plan["baseline"]),
                    "served_after": round(plan["served"]),
                },
                "sites": [
                    {
                        **site_details(sites_park[j], sites_xy[j]),
                        "people_newly_served": round(steps[j]),
                    }
                    for j in plan["sites"]
                ],
                "achieved_share": None if plan["achieved_share"] is None else round(plan["achieved_share"], 4),
            }
        first = min_new_sites(demand_xy[mask], weights[mask], existing_xy, sites_xy, TARGETS[0])
        comunas[str(comuna)] = {
            "elderly": elderly,
            "baseline_share": round(first["baseline_share"], 4),
            "max_share": round(first["max_share"], 4),
            "candidate_points": int(candidate_mask.sum()),
            "targets": targets,
        }

        expected = access_comunas[str(comuna)]
        served_now = 100 - expected["unmet_share"]
        gap = abs(first["baseline_share"] * 100 - served_now)
        if gap > RECONCILIATION_POINTS:
            raise ValueError(f"Comuna {comuna}: baseline {first['baseline_share']:.4f} differs from access by {gap:.2f} points")

    city_elderly = sum(item["elderly"] for item in comunas.values())
    if city_elderly != access.EXPECTED_ELDERLY:
        raise ValueError(f"65+ total {city_elderly} != {access.EXPECTED_ELDERLY}")

    output = {
        "parameters": {
            "radius_m": RADIUS_METRES,
            "grid_spacing_m": GRID_SPACING_METRES,
            "candidate_spacing_m": CANDIDATE_SPACING_METRES,
            "targets": TARGETS,
            "existing_facilities": {
                "climate_shelters": len(json.loads(SHELTERS.read_text(encoding="utf-8"))["features"]),
                "hospitals": len(json.loads(HOSPITALS.read_text(encoding="utf-8"))["features"]),
                "note": "counted citywide, fixed in place",
            },
            "people_method": "65+ residents of each census radio are spread evenly over its grid points; "
            "people counts are therefore fractional before rounding",
            "candidate_sites": "grid points inside public green spaces of the target comuna "
            "(static/espacio_verde_publico.geojson, City of Buenos Aires open data, CC BY 2.5 AR)",
            "solver": "exact mixed-integer program (scipy.optimize.milp, HiGHS): fewest sites whose "
            "served people reach the required count",
        },
        "comunas": comunas,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT} for {len(comunas)} comunas and {len(TARGETS)} targets.")


if __name__ == "__main__":
    main()
