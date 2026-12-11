import Link from "next/link";
import {
  CRITERIA,
  RULE_TEXT,
  criterionLabel,
  findingSources,
  type ComunaFinding,
  type FindingsResult,
} from "../../findings.ts";
import { formatCount, formatNumber, getSource, licenseText } from "../../indicators.ts";
import type { Language } from "../../language";

/** Comuna findings page. Server-rendered from the comuna values. */
export default function FindingsView({
  result,
  counts,
  access,
  language,
  basePath,
}: {
  result: FindingsResult;
  /** People aged 65+ more than 500 m from a facility, by comuna, ranked by people. */
  access: { comuna: number; elderly: number; unmet: number; share: number }[];
  /** 65+ counts by comuna, shown beside the share; ranking stays on the share. */
  counts: Record<string, { elderly: number; total: number }>;
  language: Language;
  basePath: string;
}) {
  const es = language === "es";
  const other: Language = es ? "en" : "es";
  const rules = RULE_TEXT[language];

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

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {es ? "Hallazgos por comuna" : "Findings by comuna"}
        </h1>
        <p className="text-sm text-zinc-700">{rules.method}</p>
      </header>

      <section className="space-y-2">
        <h2 className="border-b border-zinc-300 pb-1 text-lg font-semibold">
          {es ? "Regla estricta" : "Strict rule"}
        </h2>
        <p className="text-sm">{rules.strict}</p>
        {result.strict.length === 0 ? (
          <p className="font-medium">
            {es
              ? "Ninguna comuna cumple las tres condiciones a la vez."
              : "No comuna meets all three conditions at once."}
          </p>
        ) : (
          <CommunaList findings={result.strict} counts={counts} language={language} />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="border-b border-zinc-300 pb-1 text-lg font-semibold">
          {es ? "Regla de dos de tres" : "Two-of-three rule"}
        </h2>
        <p className="text-sm">{rules.twoOfThree}</p>
        {result.twoOfThree.length === 0 ? (
          <p className="font-medium">
            {es ? "Ninguna comuna cumple al menos dos condiciones." : "No comuna meets at least two conditions."}
          </p>
        ) : (
          <CommunaList findings={result.twoOfThree} counts={counts} language={language} />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="border-b border-zinc-300 pb-1 text-lg font-semibold">
          {es
            ? "Personas de 65 años y más a más de 500 m de un refugio o establecimiento"
            : "People aged 65 and over more than 500 m from a shelter or facility"}
        </h2>
        <p className="text-sm">
          {es
            ? "Ordenadas por número de personas. Línea recta desde los refugios climáticos y los establecimientos con internación mapeados."
            : "Ranked by number of people. Straight-line distance from climate shelters and mapped inpatient facilities."}
        </p>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {access.map((item) => (
            <li key={item.comuna}>
              <Link className="underline" href={`/region/comuna/${item.comuna}${es ? "" : "?lang=en"}`}>
                Comuna {item.comuna}
              </Link>
              {": "}
              <span className="font-medium">{formatNumber(item.unmet, language, 0)}</span>
              {es ? " personas" : " people"} ({formatNumber(item.share, language, 1)}%{" "}
              {es ? "de los 65+" : "of those 65+"}; {formatNumber(item.elderly, language, 0)}{" "}
              {es ? "en total" : "in total"})
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="border-b border-zinc-300 pb-1 text-lg font-semibold">
          {es ? "Fuentes y límites" : "Sources and limits"}
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-600">
          {[...findingSources(), "access" as const, "shelters" as const, "refes" as const].map((id) => {
            const source = getSource(id);
            return (
              <li key={id}>
                {source.name[language]} · {licenseText(source, language)}
                {source.caveat ? ` · ${source.caveat[language]}` : ""}
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-zinc-600">
          {es
            ? "Los hallazgos describen dónde coinciden condiciones, no causas ni riesgos individuales. Son una herramienta de orientación: no sustituyen el conocimiento local."
            : "Findings describe where conditions coincide, not causes or individual risk. They are a guide for where to look, not a substitute for local knowledge."}
        </p>
      </section>
    </main>
  );
}

function CommunaList({
  findings,
  counts,
  language,
}: {
  findings: ComunaFinding[];
  counts: Record<string, { elderly: number; total: number }>;
  language: Language;
}) {
  const es = language === "es";
  return (
    <ul className="space-y-4">
      {findings.map((finding) => (
        <li key={finding.comuna} className="space-y-1 border-b border-zinc-200 pb-3">
          <h3 className="font-medium">
            <Link className="underline" href={`/region/comuna/${finding.comuna}${es ? "" : "?lang=en"}`}>
              Comuna {finding.comuna}
            </Link>{" "}
            <span className="text-sm font-normal text-zinc-600">
              {es ? `· ${finding.count} de ${CRITERIA.length} condiciones` : `· ${finding.count} of ${CRITERIA.length} conditions`}
            </span>
          </h3>
          <ul className="space-y-0.5 text-sm">
            {finding.results.map((result) => {
              const criterion = CRITERIA.find((c) => c.id === result.criterion)!;
              const value =
                result.value === null
                  ? es
                    ? "sin datos"
                    : "no data"
                  : `${formatNumber(result.value, language, criterion.digits)}${criterion.unit}`;
              const census = counts[String(finding.comuna)];
              const withCount =
                result.criterion === "elderlyPercentage" && census
                  ? ` · ${formatCount(census.elderly, census.total, language)}`
                  : "";
              return (
                <li key={result.criterion}>
                  <span className={result.met ? "font-medium" : "text-zinc-600"}>
                    {result.met ? "● " : "○ "}
                    {criterionLabel(result.criterion, language)}
                  </span>
                  : {value}
                  {withCount}
                  {result.rank !== null &&
                    (es
                      ? ` (${result.rank}.º más desfavorable de 15)`
                      : ` (rank ${result.rank} of 15, 1 = least favourable)`)}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}
