import type { Metadata } from "next";
import FindingsView from "../components/findings/FindingsView";
import { getFindings } from "../lib/profileData";
import { languageParam } from "../utils/regionPath";

// The language comes from the request, so the route cannot be prerendered.
export const instant = false;

type Props = {
  searchParams: Promise<{ lang?: string | string[] }>;
};

export const metadata: Metadata = { title: "Hallazgos por comuna" };

export default async function FindingsPage({ searchParams }: Props) {
  const language = languageParam((await searchParams).lang);
  const { result, counts, accessByComuna } = await getFindings();
  return (
    <FindingsView
      result={result}
      counts={counts}
      access={accessByComuna}
      language={language}
      basePath="/findings"
    />
  );
}
