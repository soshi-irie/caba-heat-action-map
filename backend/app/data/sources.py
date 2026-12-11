"""Source metadata cited with tool results. Links come from DATA_SOURCES.md."""

SOURCES = {
    "census_population": {
        "title": "INDEC, Censo Nacional 2022, Table 2.1 (population by comuna)",
        "url": "https://censo.gob.ar/wp-content/uploads/2023/11/c2022_caba_est_c2_1.xlsx",
        "note": "Licence not independently confirmed.",
    },
    "census_age65": {
        "title": "INDEC, Censo 2022, person table for CABA (65 years and over), aggregated by radio",
        "url": None,
        "note": "Source URL and licence not verified; assumed CC BY-SA 4.0 pending confirmation.",
    },
    "census_radios": {
        "title": "INDEC, Censo 2022 census radio boundaries and population",
        "url": None,
        "note": "Source URL and licence not verified.",
    },
    "cool_spaces": {
        "title": "Red de Refugios Climáticos, Gobierno de la Ciudad de Buenos Aires",
        "url": "https://buenosaires.gob.ar/gcaba_historico/red-de-refugios-climaticos-de-la-ciudad-de-buenos-aires/red-de-refugios-climaticos-de-la-ciudad",
        "note": "Addresses geocoded with confidence tiers; some coordinates are approximate.",
    },
    "refes": {
        "title": "REFES inpatient facilities, August 2019",
        "url": None,
        "note": "2019 records geocoded with Nominatim; not all eligible records are mapped.",
    },
    "parks": {
        "title": "Espacios Verdes Públicos, Gobierno de la Ciudad de Buenos Aires",
        "url": "https://cdn.buenosaires.gob.ar/datosabiertos/datasets/secretaria-de-desarrollo-urbano/espacios-verdes/espacio_verde_publico.geojson",
        "note": "CC BY 2.5 Argentina.",
    },
    "trees": {
        "title": "Arbolado público lineal 2017–2018, Gobierno de la Ciudad de Buenos Aires",
        "url": "https://data.buenosaires.gob.ar/dataset/arbolado-publico-lineal/resource/ecf38a47-563f-42c1-9bd4-7cedf35d536b",
        "note": "CC BY 2.5 Argentina. Street trees only; empty tree pits excluded.",
    },
    "access": {
        "title": "Unmet need within 500 m (derived; method in data/analysis/access.py)",
        "url": None,
        "note": "Straight-line distance; 65+ residents split evenly across each radio.",
    },
    "planner": {
        "title": "Shelter gap planner (derived; method in data/analysis/planner.py)",
        "url": None,
        "note": "Minimum new sites on a 250 m grid inside public parks. Candidate sites, not siting recommendations.",
    },
}


def source_info(source_id):
    return {"id": source_id, **SOURCES[source_id]}
