import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { buildCitationGraph, placeCitationNodes } from "./citation-map";
import { getCitationMap } from "./load-citation-map";

describe("citation map", () => {
  const map = getCitationMap("p121");
  if (!map) throw new Error("p121 citation map missing");

  it("loads OccDriver as a star around the current paper", () => {
    assert.equal(map.paperId, "p121");
    assert.equal(map.nodes.length, 54);
    assert.equal(map.edges.length, 53);
    assert.ok(map.edges.every((edge) => edge.source === "p121"));
    const targets = new Set(map.edges.map((edge) => edge.target));
    assert.equal(targets.size, 53);
    assert.equal(targets.has("p121"), false);
    const cited = new Set(map.nodes.filter((node) => node.role === "cited").map((node) => node.id));
    assert.deepEqual(targets, cited);
  });

  it("does not keep edges that the file might invent between cited works", () => {
    const raw = JSON.parse(readFileSync(new URL("../../data/citation-maps/p121.json", import.meta.url), "utf8"));
    raw.edges = [
      { source: "vad", target: "pluto" },
      { source: "nuplan", target: "navsim" },
    ];
    const built = buildCitationGraph(raw, "p121");
    assert.ok(built.edges.every((edge) => edge.source === "p121"));
    assert.equal(
      built.edges.some((edge) => edge.source === "vad" || edge.source === "nuplan"),
      false,
    );
  });

  it("omits papers that are not in the citation map", () => {
    for (const node of map.nodes) {
      const text = `${node.id} ${node.label} ${node.title}`.toLowerCase();
      assert.equal(/uniad|para-?drive/.test(text), false, node.label);
    }
  });

  it("marks only OccDriver and CorrectAD as library papers", () => {
    const linked = map.nodes.filter((node) => node.libraryId).map((node) => [node.id, node.libraryId, node.label]);
    assert.deepEqual(linked, [
      ["p121", "p121", "OccDriver"],
      ["p132", "p132", "CorrectAD"],
    ]);
    const correct = map.nodes.find((node) => node.id === "p132");
    assert.equal(correct?.groupId, "background");
    assert.match(correct?.noteZh ?? "", /数据生成器/);
  });

  it("keeps group labels, colors, and the Chinese note", () => {
    assert.equal(map.groups.length, 12);
    assert.equal(map.groups[0]?.label, "占用与流场表示");
    assert.equal(new Set(map.groups.map((group) => group.color)).size, map.groups.length);
    const flow = map.nodes.find((node) => node.id === "mahjourian2022");
    assert.match(flow?.noteZh ?? "", /占用流场/);
    assert.equal(flow?.year, 2022);
    assert.equal(flow?.venue, "IEEE RA-L 2022");
  });

  it("returns nothing for a paper without a map or an unsafe id", () => {
    assert.equal(getCitationMap("p123"), null);
    assert.equal(getCitationMap("../papers"), null);
    assert.equal(getCitationMap("p121.json"), null);
    assert.equal(getCitationMap(""), null);
  });

  it("places the current paper at the center and cited works around it", () => {
    const placed = placeCitationNodes(map, 800, 600);
    const center = placed.find((node) => node.role === "center");
    assert.equal(center?.x, 400);
    assert.equal(center?.y, 300);
    const cited = placed.filter((node) => node.role !== "center");
    assert.equal(cited.length, 53);
    const distances = cited.map((node) => Math.hypot(node.x - 400, node.y - 300));
    assert.ok(Math.min(...distances) > 80);
    assert.equal(new Set(cited.map((node) => `${node.x.toFixed(3)},${node.y.toFixed(3)}`)).size, cited.length);
  });
});
