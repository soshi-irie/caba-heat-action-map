type ReferencesProps = {
  greenSpaceYear?: number | null;
  showHospitalRate: boolean;
};

export default function References({
  greenSpaceYear,
  showHospitalRate,
}: ReferencesProps) {
  return (
    <div className="text-xs text-gray-600 mt-4 space-y-2">
      <p>
        Datos de límites de comunas:{" "}
        <a
          className="underline"
          href="https://data.buenosaires.gob.ar/dataset/comunas"
        >
          Comunas
        </a>
        , Gobierno de la Ciudad de Buenos Aires,{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by/2.5/ar/"
        >
          CC BY 2.5 Argentina
        </a>
        .
      </p>
      <p>
        Landsat 8–9 Colección 2 Nivel 2, USGS/NASA. Verano 2022–23 con
        filtrado de nubes; observaciones satelitales diurnas, no temperatura del aire.{" "}
        <a
          className="underline"
          href="https://www.usgs.gov/landsat-missions/landsat-collection-2-level-2-science-products"
        >
          Información del producto
        </a>
        . La cobertura es la proporción de píxeles de la comuna con observaciones válidas.
      </p>
      <p>
        Datos de espacios verdes:{" "}
        <a
          className="underline"
          href="https://data.buenosaires.gob.ar/dataset/disposicion-urbana/resource/2a76b6aa-3811-4fc7-8e1c-67e4dc314b64"
        >
          Superficie de espacios verdes por habitante por comuna
        </a>
        , Gobierno de la Ciudad de Buenos Aires
        {greenSpaceYear != null ? ` (${greenSpaceYear})` : ""},{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by/2.5/ar/"
        >
          CC BY 2.5 Argentina
        </a>
        .
      </p>
      <p>
        Datos de arbolado público:{" "}
        <a
          className="underline"
          href="https://data.buenosaires.gob.ar/dataset/arbolado-publico-lineal/resource/ecf38a47-563f-42c1-9bd4-7cedf35d536b"
        >
          Arbolado público lineal
        </a>
        , Gobierno de la Ciudad de Buenos Aires (2017–2018),{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by/2.5/ar/"
        >
          CC BY 2.5 Argentina
        </a>
        . Se excluyen las planteras vacías y los registros sin coordenadas.
      </p>
      <p>
        Datos de establecimientos de salud: REFES, agosto de 2019. Los marcadores
        representan ubicaciones aproximadas a partir de direcciones; no se
        mapearon todos los establecimientos elegibles.{" "}
        <a className="underline" href="https://www.openstreetmap.org/copyright">
          La geocodificación utiliza datos de los colaboradores de OpenStreetMap
        </a>
        .
      </p>
      <p>
        Datos de población: INDEC,{" "}
        <a
          className="underline"
          href="https://censo.gob.ar/index.php/datos_definitivos_caba/"
        >
          resultados definitivos del Censo 2022, cuadro 7.1
        </a>
        . Porcentajes de 2022 extraídos por comuna.{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by-sa/4.0/"
        >
          CC BY-SA 4.0
        </a>
      </p>
      {showHospitalRate && (
        <p>
          Población total: INDEC,{" "}
          <a
            className="underline"
            href="https://censo.gob.ar/wp-content/uploads/2023/11/c2022_caba_est_c2_1.xlsx"
          >
            resultados definitivos del Censo 2022, cuadro 2.1
          </a>
          . Licencia no confirmada de forma independiente.
        </p>
      )}
    </div>
  );
}
