import type { Paper } from "./types";

export function sortDateKey(date: string): string {
  if (/^\d{4}-\d{2}$/.test(date)) return `${date}-01`;
  return date;
}

export function paperBlob(paper: Paper): string {
  return [
    paper.id,
    paper.title,
    paper.title_zh,
    paper.authors,
    paper.venue,
    paper.topic,
    paper.topic_secondary,
    paper.abstract,
    paper.abstract_zh,
    paper.summary_zh,
    paper.key_idea_zh,
    paper.arxiv_id,
    paper.date,
    String(paper.year),
  ]
    .join("\n")
    .toLowerCase();
}

/**
 * The search box writes the query into the URL while the user is still typing.
 * A slower navigation can arrive after a newer one. Keep the text the user
 * typed, and only adopt a URL that this session did not just write.
 */
export function settleQueryWrite(
  urlQuery: string,
  intended: string,
  inflight: readonly string[],
): { inflight: string[]; adopt: string | null } {
  const index = inflight.lastIndexOf(urlQuery);
  if (index !== -1) return { inflight: inflight.slice(index + 1), adopt: null };
  if (urlQuery !== intended) return { inflight: [], adopt: urlQuery };
  return { inflight: [...inflight], adopt: null };
}

export function matchesQuery(paper: Paper, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const blob = paperBlob(paper);
  return tokens.every((token) => blob.includes(token));
}

export function countChars(text: string): number {
  return Array.from(text.replace(/\s/g, "")).length;
}

export function excerpt(text: string, max = 96): string {
  const plain = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`[\]()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(plain);
  if (chars.length <= max) return plain;
  return `${chars.slice(0, max).join("")}…`;
}
