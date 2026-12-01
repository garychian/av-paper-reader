import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Reader } from "@/components/reader";
import { getCitationMap } from "@/lib/load-citation-map";
import { getPaper, papers, papersNewestFirst, toBrief } from "@/lib/papers";

export function generateStaticParams() {
  return papers.map((paper) => ({ id: paper.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const paper = getPaper(id);
  if (!paper) return { title: "没有这篇论文" };
  return {
    title: paper.title_zh,
    description: paper.key_idea_zh,
  };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const paper = getPaper(id);
  if (!paper) notFound();

  const ordered = papersNewestFirst();
  const index = ordered.findIndex((item) => item.id === paper.id);
  const newer = index > 0 ? toBrief(ordered[index - 1]) : null;
  const older = index >= 0 && index < ordered.length - 1 ? toBrief(ordered[index + 1]) : null;
  const related = ordered
    .filter((item) => item.topic === paper.topic && item.id !== paper.id)
    .slice(0, 4)
    .map(toBrief);

  return <Reader paper={paper} newer={newer} older={older} related={related} citationMap={getCitationMap(paper.id)} />;
}
