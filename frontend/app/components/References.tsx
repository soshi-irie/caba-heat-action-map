import { Fragment } from "react";
import { getSource, sourceIds, type RadioLayer, type SourceId } from "../indicators";
import { useLanguage } from "../language";
import type { SelectedDatasets } from "../types/map";

/** Attribution for every dataset in use, generated from the indicator registry. */
export default function References({
  selectedDatasets,
  radioLayer,
  dataYears,
}: {
  selectedDatasets: SelectedDatasets;
  radioLayer: RadioLayer | null;
  /** Years that come from the loaded data rather than from the registry. */
  dataYears: Partial<Record<SourceId, number | null | undefined>>;
}) {
  const { language } = useLanguage();

  return (
    <div className="text-xs text-gray-600 mt-4 space-y-2">
      {sourceIds
        .filter((id) => {
          const { showWhen } = getSource(id);
          if (!showWhen) return true;
          return showWhen === "radio" ? radioLayer !== null : selectedDatasets[showWhen];
        })
        .map((id) => (
          <p key={id}>
            {getSource(id).citation.map((part, index) => (
              <Fragment key={index}>
                {"href" in part ? (
                  <a className="underline" href={part.href}>
                    {part.label[language]}
                  </a>
                ) : "year" in part ? (
                  dataYears[id] != null ? ` (${dataYears[id]})` : ""
                ) : (
                  part[language]
                )}
              </Fragment>
            ))}
          </p>
        ))}
    </div>
  );
}
