import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RegionProfile from "../../../components/profile/RegionProfile";
import { COMUNA_IDS, getComunaProfile } from "../../../lib/profileData";
import { languageParam } from "../../../utils/regionPath";

// The language comes from the request, so the route cannot be prerendered.
export const instant = false;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
};

export function generateStaticParams() {
  return COMUNA_IDS.map((id) => ({ id: String(id) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const comuna = Number(id);
  return { title: COMUNA_IDS.includes(comuna) ? `Comuna ${comuna}` : undefined };
}

export default async function ComunaProfilePage({ params, searchParams }: Props) {
  const { id } = await params;
  const language = languageParam((await searchParams).lang);
  const comuna = Number(id);
  if (!COMUNA_IDS.includes(comuna) || String(comuna) !== id) notFound();

  const page = await getComunaProfile(comuna, language);
  if (!page) notFound();
  return <RegionProfile page={page} language={language} basePath={`/region/comuna/${comuna}`} />;
}
