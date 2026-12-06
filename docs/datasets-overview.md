# Datasets overview

This document lists every dataset used or considered for the Buenos Aires heat-vulnerability map: the ones in use, the ones staged for later, and candidates for the future.

"Unknown" means the licence was not found in the source or in this project's checks. It is not an assumption.

Status key:
- **In use**: loaded by the frontend from `frontend/public/`.
- **Staged**: downloaded to `data-to-be-verified/` (repository root) and not yet used by the app.
- **Candidate**: identified, not downloaded.

## In use

| Dataset | Status | Location (URL or API) | License | Notes |
|---|---|---|---|---|
| Comuna boundaries (CABA) | In use | Page: https://data.buenosaires.gob.ar/dataset/comunas. Local: `frontend/public/comunas.json` | CC BY 2.5 Argentina (per [DATA_SOURCES.md](../DATA_SOURCES.md)) | 15 comunas. |
| Population aged 65+ by comuna (2022 Census, Table 7.1) | In use | XLSX: https://censo.gob.ar/wp-content/uploads/2023/11/c2022_caba_est_c7_1.xlsx. Local: `frontend/public/elderly-population.json` | Unconfirmed. [DATA_SOURCES.md](../DATA_SOURCES.md) lists CC BY-SA 4.0 as an assumption pending confirmation. | Covers the population in private dwellings. |
| Landsat 8–9 surface temperature and reflectance (summer 2022–23) | In use | STAC API: https://planetarycomputer.microsoft.com/api/stac/v1 (collection `landsat-c2-l2`). Local: `frontend/public/surface-temperature.json`, `frontend/public/vegetation.json`. | Public domain (USGS). See [DATA_SOURCES.md](../DATA_SOURCES.md). | Surface temperature is not air temperature. Pipeline: `backend/landsat_composite.py`. |
| REFES inpatient facilities (August 2019) | In use | Local: `data/static/refes-2019-08.csv`, `frontend/public/refes-hospitals.geojson`. Source URL unverified. | Unknown | 163 of 174 eligible CABA records mapped by address geocoding; comuna assigned from boundaries. See [DATA_SOURCES.md](../DATA_SOURCES.md). |

## Staged in `data-to-be-verified/`

| Dataset | Status | Location (URL or API) | License | Notes |
|---|---|---|---|---|
| Street trees (arbolado público lineal, 2017–18) | Staged. Copy in `frontend/public/` (57 MB CSV). | Dataset page: https://data.buenosaires.gob.ar/dataset/arbolado-publico-lineal. CKAN API: https://data.buenosaires.gob.ar/api/3/action/package_show?id=arbolado-publico-lineal | CC BY 2.5 Argentina (dataset). | 370,180 rows. Needs aggregation per comuna before use. A newer census is in progress and not yet published. |
| Green space per comuna, 2011–2018 (superficie por habitante) | Staged. Copy in `frontend/public/espacios-verdes-por-comuna.csv`. | Dataset page: https://data.buenosaires.gob.ar/dataset/disposicion-urbana. CKAN API: https://data.buenosaires.gob.ar/api/3/action/package_show?id=disposicion-urbana | CC BY 2.5 Argentina (dataset). | Area per resident, not accessibility. Includes a `Total` row to exclude. |
| Green space per comuna, 2019–2023 (XLSX) | Staged: `espacios-verdes-comunas-2019-2023.xlsx` | Source URL not recorded in this project's checks. | Unknown | Licence not confirmed for this file. |
| Hospitals (GeoJSON) | Staged: `hospitales.geojson` (36 features) | CKAN ID `juqdkmgo-119` on https://data.buenosaires.gob.ar. CKAN API: https://data.buenosaires.gob.ar/api/3/action/package_show?id=juqdkmgo-119 | Dataset: CC BY 2.5 Argentina. Resource: CC BY (version unspecified). | Has a `comuna` property. |
| CESAC health centres (GeoJSON) | Staged: `cesac.geojson` (50 features) | CKAN ID `juqdkmgo-47` on https://data.buenosaires.gob.ar. CKAN API: https://data.buenosaires.gob.ar/api/3/action/package_show?id=juqdkmgo-47 | Dataset: CC BY 2.5 Argentina. Resource: CC BY 4.0. | Has a `comuna` property. |
| Historical city temperature (CSV, 1991–2026) | Staged: `temperatura-historica-ciudad.csv` | Dataset page: https://data.buenosaires.gob.ar/dataset/registro-temperatura-ciudad. CKAN API: https://data.buenosaires.gob.ar/api/3/action/package_show?id=registro-temperatura-ciudad | Dataset: CC BY 2.5 Argentina. Resource: CC BY 4.0. | Citywide context, not per comuna. Licence conflict between dataset and resource. |
| Census 2022, CABA (household, person, dwelling CSVs) | Staged: `censo-2022-caba.zip`, `censo-diccionario-variables.csv`, `censo-diccionario-categorias.csv` | Dataset page: https://www.datos.gob.ar/dataset/censo-nacional-de-poblacion-hogares-y-viviendas-20221 (resource 02-CABA) | CC BY 4.0 (per datos.gob.ar) | Long format. Needs pivoting and a radio-to-comuna mapping. |
| Census 2022 radios (census tract boundaries, SHP) | Staged: `radios-censales-2022-argentina.zip` | Dataset page: https://www.datos.gob.ar/dataset/radios-censales-censos-1991-a-2022 (public page returned 404 on one check). Also found on INDEC infra.datos.gob.ar. | CC BY 4.0 (per datos.gob.ar) | National file. The SHP file itself was downloaded and tested successfully. |
| ReNaBaP (Registro Nacional de Barrios Populares), GeoJSON | Staged: `renabap-20231205.geojson` (6,467 national features, 49 in CABA) | Dataset page: https://www.datos.gob.ar/dataset/registro-nacional-de-barrios-populares | "Creative Commons Attribution" (version not stated) | No comuna field; needs a spatial join. Completeness unverified. |

## Candidates for the future

| Dataset | Status | Location (URL or API) | License | Notes |
|---|---|---|---|---|
| Open-Meteo historical weather | Candidate (tested) | API: https://archive-api.open-meteo.com/v1/archive | CC BY 4.0 (data). Free API is non-commercial only. Limit 10,000 calls/day. | Coarse grid, citywide context. Commercial use requires a paid plan. |
| USGS Landsat STAC (other periods or scenes) | Candidate | STAC API: https://planetarycomputer.microsoft.com/api/stac/v1 | Public domain (USGS) | Same source as the in-use Landsat layer, for other periods. |
| INDEC API catalogue | Candidate | Catalogue API (URL not verified in this project). No endpoint verified for the 2022 65+ by comuna table. | Unknown for the specific table | Keep current processed census data until an endpoint is verified. |
| Sentinel-2 (vegetation, surface indicators) | Candidate (not verified in this project) | Microsoft Planetary Computer STAC: https://planetarycomputer.microsoft.com/api/stac/v1 (collection `sentinel-2-l2a`) | Unknown. Not verified in this project. | 10 m resolution. |
| MODIS land surface temperature | Candidate (not verified in this project) | NASA LP DAAC / Earthdata (search https://search.earthdata.nasa.gov) | Unknown. Not verified in this project. | Coarse resolution (about 1 km). |
| ESA WorldCover (land cover) | Candidate (not verified in this project) | Microsoft Planetary Computer STAC (collection `esa-worldcover`) | Unknown. Not verified in this project. | 10 m resolution. |
| ERA5-HEAT (heat stress reanalysis) | Candidate (not verified in this project) | Copernicus Climate Data Store: https://cds.climate.copernicus.eu | Unknown. Not verified in this project. | Gridded reanalysis; coarse for comuna comparisons. |

## Notes on licences

- The BA Data CKAN dataset licence and the resource licence can differ (for example, the city temperature dataset). Check both before use.
- Licence entries marked "Unknown" or "Unconfirmed" need checking before the data is published or distributed.
- Attribution is required under CC BY-family licences; the app does not yet display attributions.
