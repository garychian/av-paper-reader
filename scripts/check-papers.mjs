import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const papers = JSON.parse(readFileSync(new URL("../data/papers.json", import.meta.url), "utf8"));
const required = [
  "id",
  "title",
  "title_zh",
  "authors",
  "year",
  "date",
  "venue",
  "arxiv_id",
  "abs_url",
  "pdf_url",
  "official_pdf_url",
  "code_url",
  "project_url",
  "topic",
  "topic_secondary",
  "abstract",
  "abstract_zh",
  "summary_zh",
  "key_idea_zh",
  "doi",
  "source",
];
const nonempty = ["id", "title", "title_zh", "authors", "date", "venue", "abs_url", "pdf_url", "topic", "abstract", "abstract_zh", "key_idea_zh"];

assert.equal(papers.length, 92, "expected 92 papers");
assert.equal(new Set(papers.map((paper) => paper.id)).size, 92, "ids must be unique");
assert.equal(new Set(papers.map((paper) => paper.title)).size, 92, "titles must be unique");

for (const paper of papers) {
  assert.deepEqual(Object.keys(paper).sort(), [...required].sort(), `${paper.id} field set`);
  for (const key of nonempty) {
    assert.equal(typeof paper[key], "string");
    assert.ok(paper[key].trim(), `${paper.id} ${key} is empty`);
  }
  assert.equal(typeof paper.year, "number");
  assert.ok(paper.year === 2025 || paper.year === 2026, `${paper.id} year`);
}

const years = papers.reduce((counts, paper) => {
  counts[paper.year] = (counts[paper.year] ?? 0) + 1;
  return counts;
}, {});
assert.equal(years[2026], 76);
assert.equal(years[2025], 16);
console.log("papers.json: 92 records, required fields present");
