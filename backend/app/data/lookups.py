"""Data lookups: answers read from the precomputed outputs of the data pipeline.

Each function takes plain arguments and returns a JSON-serialisable dict. None of
them estimates values; the figures come from files published by data/main.py. Each
result includes plain-language method steps (with their formulas) and source IDs.
The AI layer (app/ai/tools.py) decides when these are used.
"""

import json
import os
from functools import lru_cache
from pathlib import Path

# The files the backend serves, published by data/main.py. Override with HEATWAVE_DATA_DIR.
DATA_DIR = Path(os.environ.get("HEATWAVE_DATA_DIR", Path(__file__).resolve().parents[2] / "data"))


def display(*formulas):
    """Display-math blocks placed inside a step, one per formula."""
    return "".join(f"\n\n$$\n{formula}\n$$" for formula in formulas)


@lru_cache(maxsize=None)
def load_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def unmet_need(comuna=None) -> dict:
    access = load_json(str(DATA_DIR / "access-comunas.json"))
    rows = [
        {
            "comuna": int(key),
            "elderly_65_plus": value["elderly"],
            "unmet_people": round(value["unmet"]),
            "unmet_share_percent": value["unmet_share"],
        }
        for key, value in access.items()
    ]
    rows.sort(key=lambda row: row["unmet_people"], reverse=True)
    for rank, row in enumerate(rows, start=1):
        row["rank_by_people"] = rank
    city_elderly = sum(row["elderly_65_plus"] for row in rows)
    city_unmet = sum(row["unmet_people"] for row in rows)
    result = {
        "threshold_m": 500,
        "method": "Straight-line distance to a climate shelter or mapped inpatient hospital; "
        "65+ residents split evenly across each census radio.",
        "city": {
            "elderly_65_plus": city_elderly,
            "unmet_people": city_unmet,
            "unmet_share_percent": round(city_unmet / city_elderly * 100, 2),
        },
        "method_steps": {
            "es": [
                "Para cada radio censal, calcule qué parte de su superficie está a menos de 500 m en línea recta de un refugio climático o de un hospital mapeado.",
                "Dentro de cada radio, suponga que sus residentes de 65 años o más están repartidos uniformemente. La parte de la superficie que no está cubierta indica cuántas de esas personas no tienen acceso:"
                + display(r"U_r = M_r \, u_r")
                + "\n\nDonde $U_r$ son las personas sin acceso del radio $r$, $M_r$ sus 65+ y $u_r$ la parte de su superficie que no está a menos de $500$ m de un refugio u hospital.",
                "Sume las personas sin acceso de los radios de cada comuna. El porcentaje es ese total dividido por los 65+ de la comuna, expresado como porcentaje:"
                + display(r"\text{porcentaje sin acceso} = \frac{\sum_r U_r}{M} \text{ (expresado como porcentaje)}")
                + "\n\nDonde $M$ son los 65+ de la comuna.",
                "Ordene las comunas de mayor a menor número de personas sin acceso.",
            ],
            "en": [
                "For each census radio, work out what share of its area lies within 500 m in a straight line of a climate shelter or a mapped inpatient hospital.",
                "Within each radio, assume its 65+ residents are spread evenly. The uncovered share of the area gives how many of them have no access:"
                + display(r"U_r = M_r \, u_r")
                + "\n\nWhere $U_r$ is the people without access in radio $r$, $M_r$ its 65+, and $u_r$ the share of its area not within $500$ m of a shelter or hospital.",
                "Add up the people without access across each comuna's radios. The percentage is that total divided by the comuna's 65+, expressed as a percentage:"
                + display(r"\text{percentage without access} = \frac{\sum_r U_r}{M} \text{ (as a percentage)}")
                + "\n\nWhere $M$ is the comuna's 65+.",
                "Rank the comunas from most to fewest people without access.",
            ],
        },
        "sources": ["access", "cool_spaces", "refes", "census_radios", "census_age65"],
    }
    if comuna is None:
        result["comunas"] = rows
    else:
        result["comuna"] = next(row for row in rows if row["comuna"] == comuna)
    return result


def comuna_profile(comuna: int) -> dict:
    population = load_json(str(DATA_DIR / "population-2022.json"))[str(comuna)]
    elderly = load_json(str(DATA_DIR / "elderly-population-comunas.json"))[str(comuna)]
    return {
        "comuna": comuna,
        "population_2022_total": population,
        "elderly_65_plus": elderly["elderly"],
        "elderly_share_percent": elderly["percentage"],
        "residents_in_private_dwellings": elderly["total"],
        "note": "The share uses residents in private dwellings; the 2022 total includes collective "
        "dwellings, so the two totals differ.",
        "method_steps": {
            "es": [
                "Tome la población total de la comuna del Censo 2022.",
                "Sume los residentes de 65 años o más de sus radios censales.",
                "Calcule el porcentaje dividiendo esos residentes por los residentes en viviendas particulares de la comuna, expresado como porcentaje:"
                + display(r"p = \frac{M}{V} \text{ (expresado como porcentaje)}")
                + "\n\nDonde $p$ es el porcentaje de 65+, $M$ los 65+ de la comuna y $V$ los residentes en viviendas particulares de la comuna.",
            ],
            "en": [
                "Take the comuna's total population from the 2022 census.",
                "Add up the 65+ residents of its census radios.",
                "Work out the percentage by dividing those residents by the comuna's residents in private dwellings, expressed as a percentage:"
                + display(r"p = \frac{M}{V} \text{ (as a percentage)}")
                + "\n\nWhere $p$ is the 65+ percentage, $M$ the comuna's 65+, and $V$ the comuna's residents in private dwellings.",
            ],
        },
        "sources": ["census_population", "census_age65", "census_radios"],
    }


def plan_new_sites(comuna: int, target_share: float) -> dict:
    plan = load_json(str(DATA_DIR / "planner-comunas.json"))
    comuna_plan = plan["comunas"][str(comuna)]
    target = comuna_plan["targets"][f"{target_share:.2f}"]
    params = plan["parameters"]
    shelters = params["existing_facilities"]["climate_shelters"]
    hospitals = params["existing_facilities"]["hospitals"]
    people = target["people"]
    percent = round(target_share * 100)
    method_steps = {
        "es": [
            f"Reparta los residentes de 65 años o más de cada radio censal de la comuna de manera uniforme entre puntos de una cuadrícula de {params['grid_spacing_m']} m dentro del radio. Cada punto recibe una parte igual de los 65+ de su radio:"
            + display(r"w_i = \frac{M_r}{n_r}")
            + f"\n\nDonde $M_r$ son los 65+ del radio y $n_r$ los puntos de la cuadrícula en el radio. Total de 65+ en la comuna: {people['aged_65_plus']}.",
            f"Marque un punto como ya atendido si está a menos de {params['radius_m']} m en línea recta de uno de los {shelters} refugios climáticos o de uno de los {hospitals} hospitales mapeados. Ya atendidas hoy: {people['served_now']} personas.",
            f"Calcule las personas requeridas: la meta ({percent}%) por los 65+ de la comuna, redondeado hacia arriba:"
            + display(rf"R = \lceil T \times P \rceil = \lceil {target_share} \times {people['aged_65_plus']} \rceil = {people['required']}")
            + f"\n\nDonde $T$ es la meta y $P$ los 65+ de la comuna. Requeridas: {people['required']}.",
            f"Candidatos: puntos de una cuadrícula de {params['candidate_spacing_m']} m dentro de los espacios verdes públicos de la comuna. Cada candidato atiende los puntos a menos de {params['radius_m']} m.",
            "Optimización: elija el menor número de candidatos (sitios) que, junto con las personas ya atendidas, alcance el número requerido. Es una optimización exacta, no una elección voraz:"
            + display(
                r"\min \sum_j x_j",
                r"\text{s.a.} \quad \sum_i w_i\, y_i \geq R - B, \quad y_i \leq \sum_{j \in C(i)} x_j \quad \forall i, \quad x_j, y_i \in \{0,1\}",
            )
            + "\n\nDonde $C(i) = \\{j : d(i,j) \\le 500\\}$ son los candidatos a menos de 500 m del punto $i$; $x_j = 1$ si se elige el candidato $j$ y $0$ si no; $y_i = 1$ si el punto $i$ queda atendido; $B$ las personas ya atendidas. Para verificar a mano un caso pequeño, pruebe un sitio, luego pares de sitios, luego ternas, hasta alcanzar el requerido.",
            "Sitios en el orden elegido: cada sitio suma las personas que atiende por primera vez, sin contar las ya atendidas por instalaciones existentes o por sitios anteriores:"
            + display(r"\Delta_j = \sum_{i \in N(j) \setminus A_{<j}} w_i")
            + "\n\nDonde $N(j) = \\{i : d(i,j) \\le 500\\}$ son los puntos a menos de 500 m del candidato $j$; $A_{<j}$ las personas ya atendidas antes del sitio $j$; $\\Delta_j$ el aporte del sitio $j$. Personas atendidas en total: $B + \\sum_j \\Delta_j$.",
            "Verificación: el total atendido después debe ser al menos el número requerido:"
            + display(r"B + \sum_j \Delta_j \geq R")
            + f"\n\nTotal atendido después: {people['served_after']}. Requeridas: {people['required']}.",
        ],
        "en": [
            f"Spread the 65+ residents of each census radio in the comuna evenly over points on a {params['grid_spacing_m']} m grid inside the radio. Each point gets an equal share of its radio's 65+:"
            + display(r"w_i = \frac{M_r}{n_r}")
            + f"\n\nWhere $M_r$ is the radio's 65+ and $n_r$ the grid points in the radio. Total 65+ in the comuna: {people['aged_65_plus']}.",
            f"Mark a point as already served if it lies within {params['radius_m']} m in a straight line of one of the {shelters} climate shelters or one of the {hospitals} mapped hospitals. Already served today: {people['served_now']} people.",
            f"Work out the people required: the target ({percent}%) of the comuna's 65+, rounded up:"
            + display(rf"R = \lceil T \times P \rceil = \lceil {target_share} \times {people['aged_65_plus']} \rceil = {people['required']}")
            + f"\n\nWhere $T$ is the target and $P$ the comuna's 65+. Required: {people['required']}.",
            f"Candidates: points on a {params['candidate_spacing_m']} m grid inside the comuna's public green spaces. Each candidate serves the points within {params['radius_m']} m.",
            "Optimisation: choose the smallest number of candidates (sites) that, together with the people already served, reaches the required number. This is an exact optimisation, not a greedy choice:"
            + display(
                r"\min \sum_j x_j",
                r"\text{s.t.} \quad \sum_i w_i\, y_i \geq R - B, \quad y_i \leq \sum_{j \in C(i)} x_j \quad \forall i, \quad x_j, y_i \in \{0,1\}",
            )
            + "\n\nWhere $C(i) = \\{j : d(i,j) \\le 500\\}$ are the candidates within 500 m of point $i$; $x_j = 1$ if candidate $j$ is chosen and $0$ if not; $y_i = 1$ if point $i$ is served; $B$ the people already served. To check a small case by hand, try one site, then pairs, then triples, until the required number is reached.",
            "Sites in the order chosen: each site adds the people it serves for the first time, not counting people already served by existing facilities or earlier sites:"
            + display(r"\Delta_j = \sum_{i \in N(j) \setminus A_{<j}} w_i")
            + "\n\nWhere $N(j) = \\{i : d(i,j) \\le 500\\}$ are the points within 500 m of candidate $j$; $A_{<j}$ the people already served before site $j$; $\\Delta_j$ the contribution of site $j$. Total served: $B + \\sum_j \\Delta_j$.",
            "Check: the total served afterwards must be at least the required number:"
            + display(r"B + \sum_j \Delta_j \geq R")
            + f"\n\nTotal served afterwards: {people['served_after']}. Required: {people['required']}.",
        ],
    }

    return {
        "comuna": comuna,
        "target_share": target_share,
        "method_steps": method_steps,
        "status": target["status"],
        "people": target["people"],
        "new_sites_needed": len(target["sites"]),
        "achieved_share": target["achieved_share"],
        "sites": target["sites"],
        "baseline_share": comuna_plan["baseline_share"],
        "max_share_with_all_park_points": comuna_plan["max_share"],
        "candidate_points": comuna_plan["candidate_points"],
        "method": plan["parameters"],
        "note": "Each site lists the people it newly serves, in the order given; the first site counts only "
        "people no existing facility serves. Status 'unreachable' means no set of park candidates reaches "
        "the target. Sites are candidates for a human decision, not siting recommendations.",
        "sources": ["planner", "parks", "cool_spaces", "refes", "access"],
    }


def tree_deficit(comuna: int) -> dict:
    trees = load_json(str(DATA_DIR / "tree-deficit.json"))
    comuna_trees = trees["comunas"][str(comuna)]
    return {
        "comuna": comuna,
        **comuna_trees,
        "residents_per_tree": trees["parameters"]["residents_per_tree"],
        "small_population_below": trees["parameters"]["small_population_below"],
        "note": "Deficit = ceil(residents / residents_per_tree) minus recorded street trees, per radio, "
        "summed for the comuna. Radios under the small-population threshold are excluded.",
        "method_steps": {
            "es": [
                "Cuente los árboles de calle registrados en cada radio censal, excluyendo los alcorques vacíos y los registros sin coordenadas.",
                "Calcule cuántos árboles necesita cada radio, redondeando hacia arriba:"
                + display(rf"N_r = \lceil H_r \div {trees['parameters']['residents_per_tree']} \rceil")
                + f"\n\nDonde $N_r$ son los árboles necesarios del radio $r$ y $H_r$ sus residentes; se divide entre {trees['parameters']['residents_per_tree']} residentes por árbol.",
                "El déficit de cada radio es lo necesario menos los árboles registrados, sin valores negativos: un exceso de árboles cuenta como ningún déficit:"
                + display(r"D_r = \begin{cases} N_r - T_r & \text{si } N_r > T_r \\ \text{sin déficit} & \text{si no} \end{cases}")
                + "\n\nDonde $T_r$ son los árboles registrados y $D_r$ el déficit del radio.",
                f"Excluya los radios con menos de {trees['parameters']['small_population_below']} residentes.",
                "Sume los déficits de los radios de la comuna.",
            ],
            "en": [
                "Count the street trees recorded in each census radio, excluding empty tree pits and records without coordinates.",
                "Work out how many trees each radio needs, rounded up:"
                + display(rf"N_r = \lceil H_r \div {trees['parameters']['residents_per_tree']} \rceil")
                + f"\n\nWhere $N_r$ is the trees needed in radio $r$ and $H_r$ its residents; divide by {trees['parameters']['residents_per_tree']} residents per tree.",
                "A radio's deficit is the number needed minus the trees recorded, never negative: a surplus counts as no deficit:"
                + display(r"D_r = \begin{cases} N_r - T_r & \text{if } N_r > T_r \\ \text{no deficit} & \text{otherwise} \end{cases}")
                + "\n\nWhere $T_r$ is the trees recorded and $D_r$ the radio's deficit.",
                f"Leave out radios with fewer than {trees['parameters']['small_population_below']} residents.",
                "Add up the deficits of the comuna's radios.",
            ],
        },
        "sources": ["trees", "census_radios"],
    }
