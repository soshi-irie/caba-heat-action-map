# Data sources

## Comuna boundaries

- Dataset: [Comunas](https://data.buenosaires.gob.ar/dataset/comunas)
- Publisher: Gobierno de la Ciudad de Buenos Aires
- License: [CC BY 2.5 Argentina](https://creativecommons.org/licenses/by/2.5/ar/)
- Local file: [comunas.json](./frontend/public/comunas.json)

Document any transformations or adaptations here when they are made.

## Population aged 65 and over

- Dataset: [2022 Census definitive results, Table 7.1](https://censo.gob.ar/index.php/datos_definitivos_caba/)
- [Download Table 7.1 (XLSX)](https://censo.gob.ar/wp-content/uploads/2023/11/c2022_caba_est_c7_1.xlsx)
- Publisher: INDEC, Censo Nacional de Población, Hogares y Viviendas 2022, resultados definitivos.
- Assumed license: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), pending confirmation for this table. The [INDEC census page](https://www.indec.gob.ar/indec/web/Nivel4-Tema-2-41-165?lang=en) links to this license for material on INDEC's website, unless otherwise indicated.
- Local file: [elderly-population.json](./frontend/public/elderly-population.json)
- Processing: extracted the 2022 percentages and keyed them by comuna number.
- Limitation: the 2022 figures refer to the population in private dwellings.
- Visualization: red opacity scales from 0% to 30%; values at or above 30% use full opacity. The underlying percentages remain unchanged.

## Landsat summer 2022–23

- Source: EROS Center (2020), [Landsat 8–9 OLI/TIRS Level-2, Collection 2](https://doi.org/10.5066/P9OGBGM6), USGS, accessed via the [Microsoft Planetary Computer catalog](https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2).
- License: public domain; see [USGS Landsat citation guidance](https://www.usgs.gov/media/images/landsat-product-citation-screenshot).
- Local results: [surface-temperature.json](./frontend/public/surface-temperature.json) and [vegetation.json](./frontend/public/vegetation.json); each includes scene identifiers and observation times. The original combined results are retained in [landsat-summer-2022-23.json](./frontend/public/landsat-summer-2022-23.json).
- Processing: the original comuna script is no longer in the repository; [`landsat_radios.py`](./data/prepare/landsat_radios.py) reimplements the same method and reproduces the comuna values below (see "Landsat per census radio"). The method selects intersecting Level-2 surface-temperature Tier 1 scenes with at most 50% scene-wide cloud cover, from 1 December 2022 through 28 February 2023. It masks fill, dilated cloud, high-confidence cirrus, clouds, shadows, snow, and water using QA_PIXEL; terrain-occluded pixels are excluded, as are saturated red or near-infrared pixels for NDVI.
- Measurements: surface temperature in °C and NDVI from scaled red and near-infrared reflectance. For each pixel, the script averages its available clear observations; it then averages those pixel means within each comuna. Coverage is the share of all comuna grid-cell centers, including water, with at least one valid observation; mean observations refers only to covered cells. Zero coverage is reported as missing, not zero.
- Limitations: observations are daytime satellite overpasses, not continuous measurements or air temperatures. Cloud filtering and missing Landsat surface-temperature inputs can bias coverage and the composite; a valid pixel may have only one observation. The products use a 30 m grid, but Landsat 8–9 thermal measurements have approximately 100 m native resolution.
- Visualization: temperature is scaled from 35–40 °C, and NDVI from 0.1–0.4. These ranges are fitted to the observed comuna means (about 35.9–39.2 °C and 0.16–0.34) so differences between comunas are visible; they are not absolute scales. Values outside those display ranges are capped, without changing the reported measurements.

The comuna files used by the app ([surface-temperature.json](./frontend/public/surface-temperature.json), [vegetation.json](./frontend/public/vegetation.json)) were produced by the original script and have not been regenerated. For per-radio values, see the next section.

## Green space by comuna

- Source: [Superficie de espacios verdes por habitante por comuna](https://data.buenosaires.gob.ar/dataset/disposicion-urbana/resource/2a76b6aa-3811-4fc7-8e1c-67e4dc314b64), Gobierno de la Ciudad de Buenos Aires, [CC BY 2.5 Argentina](https://creativecommons.org/licenses/by/2.5/ar/).
- Local source: [espacios-verdes-por-comuna.csv](./data/static/espacios-verdes-por-comuna.csv). Values cover 2011–2018 and are in hectares per 1,000 inhabitants.
- Processing: run `uv run python -m prepare.main --dataset green-space` from the `data/` folder. [green-spaces.json](./frontend/public/green-spaces.json) contains the latest year in the CSV (2018), one record per comuna. The citywide total is excluded.
- Visualization: comuna shading scales from 0 to 2 hectares per 1,000 inhabitants; values above the range are capped for display only.

## Street trees per radio

- Source: [Arbolado público lineal 2017–2018](https://data.buenosaires.gob.ar/dataset/arbolado-publico-lineal/resource/ecf38a47-563f-42c1-9bd4-7cedf35d536b), Gobierno de la Ciudad de Buenos Aires, [CC BY 2.5 Argentina](https://creativecommons.org/licenses/by/2.5/ar/).
- Local source: [arbolado-publico-lineal-2017-2018.csv](./data/static/arbolado-publico-lineal-2017-2018.csv). The app displays [street-trees-radios.json](./frontend/public/street-trees-radios.json) (per census radio) and [street-trees-comunas.json](./frontend/public/street-trees-comunas.json) (sums of each comuna's radios).
- Processing: run `uv run python -m prepare.street_trees_radios` from the `data/` folder. Each tree is assigned to the census radio whose polygon contains it (UTM zone 21S, EPSG:32721). Trees per hectare = recorded trees ÷ radio area in hectares. Radios with no recorded trees are 0.
- Limitations: records marked `Vacía` are excluded because they indicate empty tree pits, despite conflicting information in some rows. Records without coordinates are also excluded, as are trees outside every radio (40 of 354,835 in the current data). Counts represent recorded street trees, not all trees, canopy cover, or current conditions. Zero means no recorded trees, which is not verified absence. Radios are small (median 3.2 ha), so a few trees change the value a lot; the 1 km grid previously used was retired for this reason.
- Visualization: a colour layer, shaded per census radio on a fixed 0–50 trees-per-hectare scale (higher values capped for display only). Comunas use the same layer at comuna level.

## Hospital facilities

- Source: [REFES CSV](./data/static/refes-2019-08.csv), August 2019. Source URL and licence have not been verified.
- Processing: [refes_hospitals.py](./data/prepare/refes_hospitals.py) selects CABA facilities with inpatient typologies, geocodes cleaned addresses with Nominatim using [OpenStreetMap](https://www.openstreetmap.org/copyright), and assigns comunas by point-in-polygon against the local boundaries. The resulting [refes-hospitals.geojson](./frontend/public/refes-hospitals.geojson) contains 163 of 174 eligible records; the script excludes records without a geocode or a matched comuna.
- Visualization: circle markers show geocoded locations; popups show the assigned comuna, name, typology, and source address.
- Limitations: address geocodes and derived comunas may be inaccurate. Some records are not mapped, facilities sharing a location can overlap, and 2019 records may not reflect current conditions. Pins do not measure healthcare access or capacity.

## Mapped inpatient facilities per resident

- Population: INDEC, [2022 Census definitive results, Table 2.1](https://censo.gob.ar/wp-content/uploads/2023/11/c2022_caba_est_c2_1.xlsx), total population by comuna, transcribed into [population-2022.json](./frontend/public/population-2022.json). Licence not independently confirmed.
- Processing: count mapped REFES inpatient records by geocoded comuna, divide by the 2022 total population and multiply by 100,000. The shading scale runs from 0 to 13 facilities per 100,000 people; values above it are capped for display.
- Limitations: 11 of 174 eligible 2019 REFES records are missing from the geocoded file; zero means zero mapped records, not zero facilities. Geocoding and comuna assignment can be inaccurate. The numerator and denominator are from different years, and the ratio does not measure access, capacity, or current conditions.

## Climate shelters ("Red de Refugios Climáticos")

- Source: [Red de Refugios Climáticos](https://buenosaires.gob.ar/gcaba_historico/red-de-refugios-climaticos-de-la-ciudad-de-buenos-aires/red-de-refugios-climaticos-de-la-ciudad), Gobierno de la Ciudad de Buenos Aires. This is a heat-adaptation program, distinct from general-purpose or cold-weather shelters; the city states there is no medical care on site. Source URL and licence have not been verified; no structured dataset (CSV/GeoJSON) is published for this program.
- Extraction: the listing page (grouped by comuna, then by barrio, as venue name and address) was parsed into [refugios-climaticos.csv](./data/static/refugios-climaticos.csv), 251 records across the 15 comunas. Comuna/barrio grouping is as published; one inconsistency was preserved as found in the source (Monte Castro, a Comuna 10 barrio, is listed once under Comuna 1).
- Processing: [cool_spaces.py](./data/prepare/cool_spaces.py) converts the CSV into [cool-spaces.geojson](./frontend/public/cool-spaces.geojson). Coordinates were produced separately by geocoding each address with the City's [USIG address-normalization service](https://servicios.usig.buenosaires.gob.ar/normalizar), then checking the result against the local comuna boundaries (point-in-polygon). Addresses that didn't resolve to a street number were approximated using intersections, nearby corrections verified against official facility pages, or coarse neighborhood/park reference points; see the `confianza` (`alta`/`media`/`revisar`/`estimado`) and `nota` columns in the CSV for how each coordinate was obtained.
- Visualization: circle markers show geocoded locations; popups show the name, address, barrio, and comuna, with an "ubicación aproximada" caveat for the 8 `estimado` records.
- Limitations: this is address-based geocoding, not a surveyed or officially verified coordinate set. 224 of 251 records are high-confidence (`alta`); 11 needed an address correction or approximation (`media`); 8 geocoded confidently but land in a different comuna than the source states, often near comuna boundaries (`revisar`); 8 are inside an informal settlement (Barrio Padre Carlos Mugica/Villa 31) or an unnumbered park path and use a coarse neighborhood-level estimate instead of a street match (`estimado`). The program's roster of locations also changes over time, so this snapshot will drift from the live network.

## Census radios (boundaries)

- Source: INDEC, Censo Nacional de Población, Hogares y Viviendas 2022, national census radio boundaries (shapefile, WGS84). Source URL and licence have not been verified; the file is kept locally under `local/data-to-be-verified/` and is not in the repository.
- Processing: [radios.py](./data/prepare/radios.py) keeps the 3,820 radios whose code starts with `02` (CABA) and checks the count, unique codes and a population total of 3,095,454 (the shapefile's `POB_TOT_P`, which equals the census person table). Each radio is assigned to a comuna by its representative point inside the comuna boundaries; the script fails unless that matches the census department code for every radio (departments 007–105 map to comunas 1–15). Geometry is repaired, simplified to about 5 m with shared borders kept consistent, and rounded to 5 decimals. Run `uv run --project data python data/radios.py` from the repository root; use `--source` for a different path.
- Output: [radios.geojson](./frontend/public/radios.geojson) (about 1.3 MB) with `id`, `comuna` and `population` for each radio. Values for indicators are meant to live in separate files keyed by radio id.
- Limitations: the 3,095,454 total counts people in private dwellings, so it is 26,253 lower than the 3,121,707 in `population-2022.json`; the difference is presumably collective dwellings (not verified). Simplification changed total area by under 0.001%, but a few small radios changed by up to about 3.5% of their area. Radios are statistical units, not neighbourhoods.

## Population aged 65 and over by census radio

- Source: INDEC, 2022 Census person table for CABA (`02-caba-2022-persona.csv`, variable `PERSONA_EDADGRU`, category 3 "65 años y más"), aggregated by radio. Source URL and licence have not been verified; the file is kept under `local/data-to-be-verified/`, outside the repository.
- Processing: [elderly_radios.py](./data/prepare/elderly_radios.py) sums persons by radio and age group, then divides people aged 65+ by all people in the radio. It fails if a radio is missing, if a radio's age groups do not add up to the population in [radios.geojson](./frontend/public/radios.geojson), or if any comuna rolled up from the radios differs from [elderly-population.json](./frontend/public/elderly-population.json) by more than 0.1 points. Run `uv run --project data python data/elderly_radios.py` from the repository root.
- Comuna totals: the same script also writes [elderly-population-comunas.json](./frontend/public/elderly-population-comunas.json): for each comuna, the 65+ count, the total in private dwellings, and the share recomputed from those counts (the 1-decimal percentages in [elderly-population.json](./frontend/public/elderly-population.json) agree with it to one decimal). City totals: 537,004 aged 65+ of 3,095,454 people in private dwellings.
- Output: [elderly-population-radios.json](./frontend/public/elderly-population-radios.json), keyed by radio id, with `elderly`, `total` and `percentage` (two decimals). Radios with fewer than 50 residents also carry `small_population: true`.
- Validation: all 15 comunas computed from radios agree with the existing comuna values within 0.05 points, which is the rounding of the one-decimal reference.
- Visualization: the 65+ coloring option has a Comunas / Census radios toggle. In radio mode the shapes from `radios.geojson` are filled with the same red 0–30% scale (values above 30% are capped for display only), drawn on a canvas layer below the comuna borders, which become a non-interactive outline. The tooltip shows the radio's share and counts, a caution for radios under 50 residents, and the whole-comuna value. Other comuna data selected at the same time is not shown in radio mode.
- Limitations: as for the boundaries, the population is people in private dwellings. Shares in small radios are unstable; three radios have fewer than 50 residents, and two radios show 0% (24 and 39 residents). The shares are percentages of residents, not of households.

## Landsat per census radio

- Source and method: the same Landsat 8–9 Collection 2 Level 2 scenes and masking described above (the 9 scenes recorded in `surface-temperature.json`), averaged per census radio from [radios.geojson](./frontend/public/radios.geojson). Per pixel, clear observations are averaged; a radio's value is the mean of its pixel means. QA_PIXEL rejects fill, dilated cloud, cirrus, cloud, cloud shadow, snow and water; QA_RADSAT rejects terrain occlusion, and saturated red or NIR for NDVI. Surface temperature is `DN × 0.00341802 + 149` kelvin converted to °C; reflectance is `DN × 2.75e-5 − 0.2`.
- Processing: [landsat_radios.py](./data/prepare/landsat_radios.py). Run `uv run python -m prepare.landsat_radios` from the `data/` folder (needs network access and takes a few minutes). It fails if the scenes found in the catalog differ from the recorded set, and it fails unless the same code, run on the comuna boundaries, reproduces the app's comuna means within 0.05 °C for temperature, 0.005 for NDVI and 0.02 in coverage. The comuna values reproduced are within 0.017 °C and 0.002 NDVI. A repeat run produced identical output.
- Output: [surface-temperature-radios.json](./frontend/public/surface-temperature-radios.json) and [vegetation-radios.json](./frontend/public/vegetation-radios.json), keyed by radio id with `mean`, `coverage` (share of the radio's 30 m grid cells, water included, with at least one valid observation), `mean_observations` (per covered cell) and `cells`. All 3,820 radios have data; the lowest coverage is 62%. Radio means range 31.0–47.6 °C (5th–95th percentile 33.6–41.4) and NDVI 0.05–0.63 (0.10–0.36).
- Visualization: in census radio mode, temperature is scaled 33–42 °C and NDVI 0.1–0.4; values outside are capped for display only. These ranges are fitted to the radio values and differ from the comuna temperature scale (35–40 °C).
- Limitations: radios are small (median about 35 grid cells, roughly 3 hectares), while Landsat's thermal band has about 100 m native resolution. A typical radio therefore covers a fraction of one real thermal pixel, and radio temperatures show the surrounding ~100 m, not the radio itself; neighbouring radios are not independent. NDVI is native 30 m and less affected. Some radios rest on a single observation (the minimum mean is 1.03 observations per pixel), the composite covers one summer, and values are daytime surface temperatures, not air temperatures.

## Region profile pages

- What they are: `/region/comuna/<n>` and `/region/radio/<code>`, one per comuna (15) and census radio (3,820). Each shows every profiled indicator in three dimensions (exposure, sensitivity, adaptive capacity), with its value, its place among regions of the same level, and the sources it rests on. The language is set by `?lang=en`; the map popup links there.
- Place among regions: a mid-rank percentile across all regions at that level (15 comunas, or 3,820 radios), with ties shared. Direction decides whether a higher value is less favourable. Positions describe where a value sits. They are not a vulnerability score, and indicators are not added together.
- Comparison: a radio also shows its comuna's value. Radio rows only exist where the indicator is published at radio level; the rest say "not available at this level" rather than being hidden.
- Distances (radio profiles only): straight-line (great-circle) distance in metres from the radio's area-weighted centre to the nearest climate shelter and to the nearest REFES inpatient facility mapped in [refes-hospitals.geojson](./frontend/public/refes-hospitals.geojson) and [cool-spaces.geojson](./frontend/public/cool-spaces.geojson). Not walking distance; not a measure of access, capacity, or waiting times. Limitations: shelter and facility locations are approximate (see the source notes above), facilities that could not be mapped are missing, and a radio centre is not necessarily a place people go. Distances for the city's radios range from about 0 to 15 km.
- Small radios: radios with fewer than 50 residents are flagged on every row, because their percentages are unstable.
- Not included yet: street trees in region profiles (per-radio and per-comuna values exist, but streetTrees is still unprofiled), and census-based deprivation indicators.
- Verified in a browser at 1280 and 390 px wide, in both languages, for a comuna and a radio (including a small one); unknown codes return 404. The profile logic is covered by `tests/profile-model.test.mjs`, `tests/geo.test.mjs` and `tests/profile.test.mjs`.

## Comuna findings (`/findings`)

- What it shows: for each of the 15 comunas, whether it is in the least favourable tercile (the 5 most adverse of 15) on each of three conditions: a high share aged 65 and over ([censusAge65](#population-aged-65-and-over)), high surface temperature and low NDVI ([Landsat](#landsat-summer-2022-23)). Two rules are shown side by side: all three conditions (strict), and at least two of three.
- Method: rank-based, so ties at the cut-off can enlarge a tercile. Rankings compare comunas only; they are not scores, and the three conditions are not added together. Findings describe where conditions coincide, not causes or individual risk.
- Result on the current data: no comuna meets all three conditions. Comunas 2, 7 and 10 meet two each (2: 65+ and NDVI; 7: temperature and NDVI; 10: 65+ and temperature).
- Limitations: 15 units give coarse ranks, so a one-comuna change can alter a finding. The 65+ figures describe private dwellings in 2022; the temperature is daytime surface temperature from one summer; NDVI is a summer value. Radio and barrio findings are not included.
- Verified by tests on the real comuna values (`tests/findings.test.mjs`, 9 tests, including a direction mutation check), and in the browser in Spanish and English.

## Counts behind the 65+ shares

- Every 65+ share is shown with its count: comuna tooltips and profiles give the share and "X de Y personas" (in English, "X of Y people"), and the findings page shows the count beside the share. Counts are people in private dwellings; the 26,253 people in collective dwellings are not counted anywhere on the site. Rankings and the map colour scale still use the share.

## Unmet need: 65+ residents beyond 500 m of a facility

- What it measures: people aged 65 and over living more than 500 m in a straight line from a climate shelter or a mapped inpatient facility ([REFES](#hospital-facilities)). Facilities are pooled: a resident is served if either kind is within 500 m. Shown as people, with their share of the comuna's 65+ population, and ranked by people.
- Method: [access.py](./data/analysis/access.py) buffers each facility by 500 m in a metric projection (EPSG:32721), merges the buffers and intersects them with each census radio. The served share of a radio is its covered area divided by its area; its 65+ count is split by that share, assuming residents are spread evenly within the radio. Comunas are sums of radios. Outputs: [access-radios.json](./frontend/public/access-radios.json) and [access-comunas.json](./frontend/public/access-comunas.json).
- Checks: the 65+ total must equal 537,004; radio ids must match the boundary file; unmet counts never exceed a radio's 65+ count.
- Limitations: straight-line distance, not walking, so it overstates access where streets are indirect and understates it where they are not. Shelter and facility locations are approximate, and only 163 of 174 eligible hospitals are mapped. Radios wider than 1 km (1.6% of radios, 1.7% of people) are flagged as approximate, because the even-spread assumption is weakest there. Counts are people in private dwellings.
- Verified by `data/tests/test_access.py` (8 tests with exact geometric answers) and in the browser on a comuna profile, a wide radio, and the findings ranking.
- Map layer: "Personas de 65 años y más sin cobertura a 500 m" (Establecimientos group) colours comunas by unmet people on a fixed 0–16.000 scale (just above the largest comuna); the tooltip gives the count and its share of the comuna's 65+. The same layer can also be drawn per census radio (0–200 people, fixed scale), with each radio's count and 65+ total in its tooltip; radios wider than 1 km are marked approximate.

## Public green spaces (shelter candidate sites)

- Source: [Espacios Verdes Públicos](https://cdn.buenosaires.gob.ar/datosabiertos/datasets/secretaria-de-desarrollo-urbano/espacios-verdes/espacio_verde_publico.geojson), Gobierno de la Ciudad de Buenos Aires, [CC BY 2.5 Argentina](https://creativecommons.org/licenses/by/2.5/ar/). Downloaded on 2026-12-11 to [espacio_verde_publico.geojson](./data/static/espacio_verde_publico.geojson), 2,176 polygons (parks, plazas, playgrounds, sports grounds).
- Processing: [planner.py](./data/analysis/planner.py) samples points on a 250 m grid inside each polygon of the target comuna (the `comuna` field) and uses them as the only places where new shelters can be placed in the gap planner.
- Limitations: only green spaces count as public land. Streets, schools and public buildings are excluded. Polygons with no area are skipped. Grid points are candidates for a human decision, not siting recommendations.
