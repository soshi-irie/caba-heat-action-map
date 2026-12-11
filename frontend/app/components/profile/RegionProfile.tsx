import Link from "next/link";
import type { Language } from "../../language";
import type { ProfilePage } from "../../lib/profileData";
import type { RowView } from "../../profileModel.ts";
import LocatorMap from "./LocatorMap";

/** Full profile of one comuna or census radio. Server-rendered. */
export default function RegionProfile({
  page,
  language,
  basePath,
}: {
  page: ProfilePage;
  language: Language;
  /** The page's own path, for the language switch. */
  basePath: string;
}) {
  const es = language === "es";
  const other: Language = es ? "en" : "es";

  return (
    <main className="mx-auto max-w-3xl space-y-8 p-6 text-zinc-900">
      <nav className="flex items-center justify-between text-sm">
        <Link className="underline" href="/">
          {es ? "← Volver al mapa" : "← Back to the map"}
        </Link>
        <a className="underline" href={`${basePath}?lang=${other}`} lang={other}>
          {es ? "English" : "Español"}
        </a>
      </nav>

      <header className="space-y-1">
        <p className="text-sm text-zinc-600">{page.subtitle}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{page.title}</h1>
      </header>

      <LocatorMap region={page.locator.region} comuna={page.locator.comuna} />

      {page.sections.map((section) => (
        <section key={section.dimension} aria-labelledby={`section-${section.dimension}`} className="space-y-2">
          <h2 id={`section-${section.dimension}`} className="border-b border-zinc-300 pb-1 text-lg font-semibold">
            {section.label}
          </h2>
          {section.rows.length === 0 ? (
            <p className="text-sm text-zinc-600">
              {es ? "Sin indicadores en esta dimensión." : "No indicators in this dimension."}
            </p>
          ) : (
            section.rows.map((row) => <Row key={row.id} row={row} language={language} />)
          )}
        </section>
      ))}

      <p className="text-xs text-zinc-600">
        {es
          ? "Las posiciones describen dónde está cada valor entre las regiones del mismo nivel. No son un puntaje de vulnerabilidad: los indicadores no se suman entre sí."
          : "Positions describe where each value sits among the regions at the same level. They are not a vulnerability score: indicators are not added together."}
      </p>
    </main>
  );
}

function Row({ row, language }: { row: RowView; language: Language }) {
  const es = language === "es";
  return (
    <article className="space-y-1 border-b border-zinc-200 py-4">
      <h3 className="font-medium">{row.label}</h3>
      {row.value !== null ? (
        <p className="text-xl font-semibold">{row.value}</p>
      ) : (
        <p className="text-sm text-zinc-600">{row.statusText}</p>
      )}
      {row.comunaValue !== null && (
        <p className="text-sm">
          {es ? "Toda la comuna: " : "Whole comuna: "}
          {row.comunaValue}
        </p>
      )}
      {row.percentile !== null && (
        <div className="space-y-1">
          <div
            role="meter"
            aria-label={es ? `Percentil de ${row.label}` : `Percentile of ${row.label}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={row.percentile}
            className="h-2 w-full rounded bg-zinc-200"
          >
            <div className="h-2 rounded bg-zinc-500" style={{ width: `${row.percentile}%` }} />
          </div>
          <p className="text-sm">
            {es ? `Percentil ${row.percentile}` : `Percentile ${row.percentile}`}
          </p>
        </div>
      )}
      {row.position !== null && (
        <p className="text-sm">
          {row.position}
          {row.standing !== null ? ` · ${row.standing}` : ""}
        </p>
      )}
      {row.approximate && (
        <p className="text-xs text-amber-800">
          {es
            ? "Radio de más de 1 km: el cálculo supone que los residentes se reparten uniformemente y es aproximado."
            : "Radio wider than 1 km: the estimate assumes residents are spread evenly and is approximate."}
        </p>
      )}
      {row.unreliable && (
        <p className="text-xs text-amber-800">
          {es
            ? "Menos de 50 residentes: los valores de este radio son poco fiables."
            : "Fewer than 50 residents: this radio's values are unreliable."}
        </p>
      )}
      {row.sources.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-zinc-600">
          {row.sources.map((source) => (
            <li key={source}>{source}</li>
          ))}
        </ul>
      )}
    </article>
  );
}
