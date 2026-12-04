import raw from "../../data/papers.json";
import references from "../../data/reference-papers.json";
import aliases from "../../data/reference-aliases.json";
import { sortDateKey } from "@/lib/search";
import type { Paper, PaperBrief } from "@/lib/types";

const seedAliases = aliases as Record<string, { title: string; year: number }[]>;
export const seedPapers = (raw as Paper[]).map(paper => ({ ...paper, citationAliases: seedAliases[paper.id] ?? [] }));
export const referencePapers = references as Paper[];
export const papers = [...seedPapers, ...referencePapers];

function citationKey(title: string, year: number) {
  return `${title.normalize('NFKC').toLowerCase().replace(/[‐‑‒–—−]/g, '-').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()}\u0000${year}`;
}
const citationMatches = new Map<string, Set<Paper>>();
for (const paper of papers) {
  for (const alias of [{ title: paper.title, year: paper.year }, ...(paper.citationAliases ?? [])]) {
    const key = citationKey(alias.title, alias.year);
    const matches = citationMatches.get(key) ?? new Set<Paper>();
    matches.add(paper); citationMatches.set(key, matches);
  }
}
export function findPaperForCitation(title: string, year: number): Paper | undefined {
  const matches = citationMatches.get(citationKey(title, year));
  return matches?.size === 1 ? [...matches][0] : undefined;
}

const byId = new Map(papers.map((paper) => [paper.id, paper]));

export function getPaper(id: string): Paper | undefined {
  return byId.get(id);
}

export function toBrief(paper: Paper): PaperBrief {
  return {
    id: paper.id,
    title: paper.title,
    title_zh: paper.title_zh,
    venue: paper.venue,
    date: paper.date,
    topic: paper.topic,
  };
}

export function papersNewestFirst(): Paper[] {
  return [...papers].sort((a, b) => {
    const byDate = sortDateKey(b.date).localeCompare(sortDateKey(a.date));
    if (byDate !== 0) return byDate;
    return a.title.localeCompare(b.title);
  });
}

function counted<T extends string | number>(values: T[]): { value: T; count: number }[] {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || String(a.value).localeCompare(String(b.value), "zh-Hans"));
}

export const topicOptions = counted(papers.map((paper) => paper.topic));
export const yearOptions = counted(papers.map((paper) => paper.year));
export const venueOptions = counted(papers.map((paper) => paper.venue));

export function paperLinks(paper: Paper): { label: string; href: string }[] {
  const links: { label: string; href: string }[] = [];
  if (paper.abs_url) links.push({ label: "摘要页", href: paper.abs_url });
  if (paper.pdf_url) {
    const hasOfficial = Boolean(paper.official_pdf_url) && paper.official_pdf_url !== paper.pdf_url;
    links.push({ label: hasOfficial ? "预印本 PDF" : "PDF", href: paper.pdf_url });
  }
  if (paper.official_pdf_url && paper.official_pdf_url !== paper.pdf_url) {
    links.push({ label: "会议 PDF", href: paper.official_pdf_url });
  }
  if (paper.code_url) links.push({ label: "代码", href: paper.code_url });
  if (paper.project_url) links.push({ label: "项目", href: paper.project_url });
  if (paper.doi) {
    links.push({
      label: "DOI",
      href: paper.doi.startsWith("http") ? paper.doi : `https://doi.org/${paper.doi}`,
    });
  }
  return links;
}

export const coverageNote =
  "这批种子收录 2025 年 10 月至 2026 年 9 月已发表或已接收的论文，记录来自 CVF Open Access、ECCV 2026、OpenAlex 与 arXiv，并经来源页面核对。中文译文是数据集提供的忠实翻译，引用请以英文原文为准。它是精选种子而不是穷尽检索：期刊、部分研讨会，以及 OpenAlex 收录不足的 NeurIPS、CoRL 论文较少。没有代码链接不代表作者没有开源。部分会议论文的 arXiv 预印本可能早于会议窗口。";
