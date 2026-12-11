import {
  formatNumber,
  getScale,
  indicators,
  type ColorIndicator,
  type GridIndicator,
  type RadioLayer,
  type Scale,
} from "../indicators";
import { useLanguage } from "../language";
import type { MapColorLayer } from "../types/map";

function gradient({ color, opacity }: Scale) {
  const [low, high] = opacity ?? [0, 1];
  const stop = (alpha: number) =>
    alpha === 0 ? "transparent" : `color-mix(in srgb, ${color} ${alpha * 100}%, transparent)`;
  return `linear-gradient(to right, ${stop(low)}, ${stop(high)})`;
}

function ScaleLegend({
  indicator,
  scale,
  unit,
  note,
  greenSpaceYear,
}: {
  indicator: ColorIndicator | GridIndicator;
  scale: Scale;
  unit: string;
  note: string;
  greenSpaceYear?: number | null;
}) {
  const { language } = useLanguage();
  const { legend } = indicator;
  const labels = [
    `${formatNumber(scale.min, language)}${unit}`,
    ...(legend.midLabel
      ? [`${formatNumber((scale.min + scale.max) / 2, language)}${unit}`]
      : []),
    `${formatNumber(scale.max, language)}${unit}+`,
  ];
  const title = legend.title?.(language, greenSpaceYear);
  return (
    <div className="mt-4">
      {title && <p className="text-sm font-medium">{title}</p>}
      <div
        aria-hidden="true"
        className="h-4 border border-zinc-400"
        style={{ background: gradient(scale) }}
      />
      <div className="flex justify-between text-sm">
        {labels.map((label, index) => (
          <span key={index}>{label}</span>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2 text-sm">
        <span
          aria-hidden="true"
          className={`h-4 w-4 border border-zinc-400 bg-zinc-200 ${legend.noDataOpacityClass ?? "opacity-70"}`}
        />
        {(legend.noData ?? { es: "Sin datos", en: "No data" })[language]}
      </div>
      <p className="mt-3 text-sm">{note}</p>
    </div>
  );
}

export default function Legend({
  colorLayer,
  greenSpaceYear,
  radioLayer,
}: {
  colorLayer: MapColorLayer;
  greenSpaceYear?: number | null;
  radioLayer: RadioLayer | null;
}) {
  const { language } = useLanguage();

  const colored = colorLayer === "none" ? null : indicators[colorLayer];
  const perRadio = colorLayer !== "none" && radioLayer === colorLayer;
  const radioNote =
    perRadio && colored && "radio" in colored ? colored.radio?.note : undefined;

  return (
    <>
      {colored && colorLayer !== "none" && (
        <ScaleLegend
          indicator={colored}
          scale={getScale(colorLayer, perRadio)}
          unit={colored.unit}
          note={(radioNote ?? colored.legend.note)[language]}
          greenSpaceYear={greenSpaceYear}
        />
      )}
    </>
  );
}
