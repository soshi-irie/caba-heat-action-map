import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RegionProfile from "../../../components/profile/RegionProfile";
import { getRadioProfile } from "../../../lib/profileData";
import { languageParam } from "../../../utils/regionPath";

// The language comes from the request, so the route cannot be prerendered.
export const instant = false;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Radio censal ${id}` };
}

export default async function RadioProfilePage({ params, searchParams }: Props) {
  const { id } = await params;
  const language = languageParam((await searchParams).lang);
  const page = await getRadioProfile(id, language);
  if (!page) notFound();
  return <RegionProfile page={page} language={language} basePath={`/region/radio/${id}`} />;
}
