import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countChars, matchesQuery, settleQueryWrite, sortDateKey } from "./search";
import type { Paper } from "./types";

function paper(partial: Partial<Paper>): Paper {
  return {
    id: "p1",
    title: "ScenePilot",
    title_zh: "场景领航",
    authors: "Ada Lovelace",
    year: 2026,
    date: "2026-09",
    venue: "ICML 2026",
    arxiv_id: "2605.21168",
    abs_url: "https://arxiv.org/abs/2605.21168",
    pdf_url: "https://arxiv.org/pdf/2605.21168",
    official_pdf_url: "",
    code_url: "",
    project_url: "",
    topic: "仿真与数据",
    topic_secondary: "",
    abstract: "boundary band scenarios",
    abstract_zh: "边界带场景",
    summary_zh: "",
    key_idea_zh: "在物理边界上生成关键场景",
    doi: "",
    source: "",
    ...partial,
  };
}

describe("search", () => {
  it("requires every token and pads year-month dates", () => {
    const row = paper({});
    assert.equal(matchesQuery(row, "scenepilot 边界"), true);
    assert.equal(matchesQuery(row, "scenepilot 规划"), false);
    assert.equal(sortDateKey("2025-10"), "2025-10-01");
    assert.equal(sortDateKey("2026-09-29"), "2026-09-29");
    assert.equal(countChars(" 边界 带 "), 3);
  });

  it("ignores a stale search url that arrives after a newer keystroke", () => {
    const late = settleQueryWrite("q=S", "q=ScenePilot", ["q=S", "q=ScenePilot"]);
    assert.equal(late.adopt, null);
    assert.deepEqual(late.inflight, ["q=ScenePilot"]);

    const landed = settleQueryWrite("q=ScenePilot", "q=ScenePilot", late.inflight);
    assert.equal(landed.adopt, null);
    assert.deepEqual(landed.inflight, []);

    const back = settleQueryWrite("", "q=ScenePilot", []);
    assert.equal(back.adopt, "");
  });
});
