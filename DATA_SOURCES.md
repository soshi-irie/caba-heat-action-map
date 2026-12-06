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
- Processing: [`landsat_composite.py`](./backend/landsat_composite.py) selects intersecting Level-2 surface-temperature Tier 1 scenes with at most 50% scene-wide cloud cover, from 1 December 2022 through 28 February 2023. It masks fill, dilated cloud, high-confidence cirrus, clouds, shadows, snow, and water using QA_PIXEL; terrain-occluded pixels are excluded, as are saturated red or near-infrared pixels for NDVI.
- Measurements: surface temperature in °C and NDVI from scaled red and near-infrared reflectance. For each pixel, the script averages its available clear observations; it then averages those pixel means within each comuna. Coverage is the share of all comuna grid-cell centers, including water, with at least one valid observation; mean observations refers only to covered cells. Zero coverage is reported as missing, not zero.
- Limitations: observations are daytime satellite overpasses, not continuous measurements or air temperatures. Cloud filtering and missing Landsat surface-temperature inputs can bias coverage and the composite; a valid pixel may have only one observation. The products use a 30 m grid, but Landsat 8–9 thermal measurements have approximately 100 m native resolution.
- Visualization: temperature is scaled from 20–50 °C, and NDVI from 0–0.8; values outside those display ranges are capped, without changing the reported measurements.

To regenerate the composite, install `backend/requirements.txt`, then run `cd backend && python -m landsat_composite`. The script needs network access to the catalog and imagery. It produces the combined file only; the two files used by the app must be updated separately.

## Green space by comuna

- Source: [Superficie de espacios verdes por habitante por comuna](https://data.buenosaires.gob.ar/dataset/disposicion-urbana/resource/2a76b6aa-3811-4fc7-8e1c-67e4dc314b64), Gobierno de la Ciudad de Buenos Aires, [CC BY 2.5 Argentina](https://creativecommons.org/licenses/by/2.5/ar/).
- Local source: [espacios-verdes-por-comuna.csv](./data/static/espacios-verdes-por-comuna.csv). Values cover 2011–2018 and are in hectares per 1,000 inhabitants.
- Processing: run `uv run --project data python data/main.py --dataset green-space` from the repository root. [green-spaces.json](./frontend/public/green-spaces.json) contains the latest year in the CSV (2018), one record per comuna. The citywide total is excluded.
- Visualization: comuna shading scales from 0 to 2 hectares per 1,000 inhabitants; values above the range are capped for display only.

## Street-tree grid

- Source: [Arbolado público lineal 2017–2018](https://data.buenosaires.gob.ar/dataset/arbolado-publico-lineal/resource/ecf38a47-563f-42c1-9bd4-7cedf35d536b), Gobierno de la Ciudad de Buenos Aires, [CC BY 2.5 Argentina](https://creativecommons.org/licenses/by/2.5/ar/).
- Local source: [arbolado-publico-lineal-2017-2018.csv](./data/static/arbolado-publico-lineal-2017-2018.csv). The app displays the generated [street-trees-grid.geojson](./frontend/public/street-trees-grid.geojson).
- Processing: run `uv run --project data python data/main.py` from the repository root. Coordinates are projected to UTM zone 21S (EPSG:32721), assigned to a fixed 1 km grid aligned to the projected origin, then grid corners are transformed to longitude and latitude for GeoJSON. Only squares with records are emitted; squares are not clipped to city boundaries.
- Limitations: records marked `Vacía` are excluded because they indicate empty tree pits, despite conflicting information in some rows. Records without coordinates are also excluded. Counts represent recorded street trees, not all trees, canopy cover, or current conditions. A missing grid square should not be interpreted as verified absence of trees.
- Visualization: an independent grid overlay scales from 0 to 3,500 recorded trees per square; higher values are capped for display only. Counts are not normalized by the portion of a square within the city.

## Hospital facilities

- Source: [REFES CSV](./data/static/refes-2019-08.csv), August 2019. Source URL and licence have not been verified.
- Processing: [refes_hospitals.py](./data/refes_hospitals.py) selects CABA facilities with inpatient typologies, geocodes cleaned addresses with Nominatim using [OpenStreetMap](https://www.openstreetmap.org/copyright), and assigns comunas by point-in-polygon against the local boundaries. The resulting [refes-hospitals.geojson](./frontend/public/refes-hospitals.geojson) contains 163 of 174 eligible records; the script excludes records without a geocode or a matched comuna.
- Visualization: circle markers show geocoded locations; popups show the assigned comuna, name, typology, and source address.
- Limitations: address geocodes and derived comunas may be inaccurate. Some records are not mapped, facilities sharing a location can overlap, and 2019 records may not reflect current conditions. Pins do not measure healthcare access or capacity.

## Mapped inpatient facilities per resident

- Population: INDEC, [2022 Census definitive results, Table 2.1](https://censo.gob.ar/wp-content/uploads/2023/11/c2022_caba_est_c2_1.xlsx), total population by comuna, transcribed into [population-2022.json](./frontend/public/population-2022.json). Licence not independently confirmed.
- Processing: count mapped REFES inpatient records by geocoded comuna, divide by the 2022 total population and multiply by 100,000. The shading scale runs from 0 to 13 facilities per 100,000 people; values above it are capped for display.
- Limitations: 11 of 174 eligible 2019 REFES records are missing from the geocoded file; zero means zero mapped records, not zero facilities. Geocoding and comuna assignment can be inaccurate. The numerator and denominator are from different years, and the ratio does not measure access, capacity, or current conditions.
