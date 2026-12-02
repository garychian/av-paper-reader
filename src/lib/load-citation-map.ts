import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildCitationGraph, type CitationGraphData } from "@/lib/citation-map";

const DIR = join(process.cwd(), "data", "citation-maps");
const PAPER_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/;

/** Load `data/citation-maps/<paperId>.json`. Missing files return null. */
export function getCitationMap(paperId: string): CitationGraphData | null {
  if (!PAPER_ID.test(paperId)) return null;
  const file = resolve(DIR, `${paperId}.json`);
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  return buildCitationGraph(JSON.parse(text) as unknown, paperId);
}
