/**
 * Citation-map shape shared by the server loader and the browser graph.
 * Edges are not taken from the file: each map is a star from the current paper
 * to the works it cites, with no links invented between those works.
 * Files live in `data/citation-maps/<paperId>.json` and are read on the server.
 */

const COLOR_HINTS: Record<string, { l: number; c: number; h: number }> = {
  teal: { l: 0.55, c: 0.12, h: 178 },
  cyan: { l: 0.56, c: 0.11, h: 210 },
  indigo: { l: 0.52, c: 0.14, h: 272 },
  orange: { l: 0.64, c: 0.15, h: 52 },
  purple: { l: 0.54, c: 0.15, h: 322 },
  rose: { l: 0.57, c: 0.15, h: 12 },
  slate: { l: 0.5, c: 0.035, h: 250 },
  gray: { l: 0.55, c: 0.015, h: 95 },
};

export type CitationGraphNode = {
  id: string;
  label: string;
  title: string;
  authors: string;
  year: number;
  venue: string;
  noteZh?: string;
  libraryId?: string;
  groupId?: string;
  role: "center" | "cited" | "paper";
  /** Distinct source papers citing this work within a topic graph. */
  citationCount?: number;
  source?: { pages: number[]; reference: string };
};

export type CitationGraphGroup = {
  id: string;
  label: string;
  color: string;
  count: number;
};

export type CitationGraphEdge = {
  source: string;
  target: string;
  sourcePages?: number[];
  sourceReference?: string;
};

export type CitationGraphData = {
  paperId: string;
  mode?: "topic";
  title?: string;
  sourcePaperCount?: number;
  mappedPaperCount?: number;
  groups: CitationGraphGroup[];
  nodes: CitationGraphNode[];
  edges: CitationGraphEdge[];
  coverage?: { status: "complete" | "partial"; noteZh: string; totalReferences?: number; includedReferences: number };
};

export type PlacedCitationNode = CitationGraphNode & {
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx?: number;
  vy?: number;
  fx?: number | null;
  fy?: number | null;
};

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`引用图谱缺少 ${field}`);
  return value.trim();
}

function optionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

export function citationGroupColor(colorHint: string, variant: number): string {
  const hint = COLOR_HINTS[colorHint] ?? COLOR_HINTS.slate;
  const lightness = Math.min(0.72, hint.l + variant * 0.04);
  const hue = hint.h + variant * 18;
  return `oklch(${lightness.toFixed(3)} ${hint.c.toFixed(3)} ${hue.toFixed(1)})`;
}

export function buildCitationGraph(raw: unknown, expectedPaperId?: string): CitationGraphData {
  const map = record(raw);
  if (!map) throw new Error("引用图谱格式不正确");
  const paperId = requiredString(map.paperId, "paperId");
  if (expectedPaperId && paperId !== expectedPaperId) {
    throw new Error(`引用图谱 paperId 与文件名不一致：${expectedPaperId}`);
  }
  if (!Array.isArray(map.groups) || !Array.isArray(map.nodes)) throw new Error("引用图谱缺少 groups 或 nodes");

  const groupsIn: { id: string; label: string; colorHint: string }[] = [];
  const seenGroups = new Set<string>();
  const hintVariants = new Map<string, number>();
  for (const item of map.groups) {
    const group = record(item);
    if (!group) throw new Error("引用图谱的分组格式不正确");
    const id = requiredString(group.id, "group.id");
    if (seenGroups.has(id)) throw new Error(`引用图谱分组重复：${id}`);
    seenGroups.add(id);
    const colorHint = requiredString(group.colorHint, `group.${id}.colorHint`);
    groupsIn.push({ id, label: requiredString(group.label, `group.${id}.label`), colorHint });
    hintVariants.set(colorHint, hintVariants.get(colorHint) ?? 0);
  }

  const colorByHintCount = new Map<string, number>();
  const colorByGroup = new Map<string, string>();
  for (const group of groupsIn) {
    const variant = colorByHintCount.get(group.colorHint) ?? 0;
    colorByHintCount.set(group.colorHint, variant + 1);
    colorByGroup.set(group.id, citationGroupColor(group.colorHint, variant));
  }

  const nodes: CitationGraphNode[] = [];
  const seenNodes = new Set<string>();
  let centerCount = 0;
  for (const item of map.nodes) {
    const node = record(item);
    if (!node) throw new Error("引用图谱的节点格式不正确");
    const id = requiredString(node.id, "node.id");
    if (seenNodes.has(id)) throw new Error(`引用图谱节点重复：${id}`);
    seenNodes.add(id);
    const role = node.role === "center" ? "center" : "cited";
    if (role === "center") centerCount += 1;
    const groupId = optionalString(node.group);
    if (role === "cited") {
      if (!groupId || !seenGroups.has(groupId)) throw new Error(`引用图谱节点 ${id} 的分组不存在`);
    }
    nodes.push({
      id,
      label: requiredString(node.label, `node.${id}.label`),
      title: requiredString(node.title, `node.${id}.title`),
      authors: requiredString(node.authors, `node.${id}.authors`),
      year: typeof node.year === "number" && Number.isFinite(node.year) ? node.year : Number.NaN,
      venue: requiredString(node.venue, `node.${id}.venue`),
      noteZh: optionalString(node.noteZh),
      libraryId: optionalString(node.libraryId),
      groupId: role === "cited" ? groupId : undefined,
      role,
      source: readSource(node.source),
    });
    if (!Number.isFinite(nodes[nodes.length - 1].year)) throw new Error(`引用图谱节点 ${id} 缺少年份`);
  }
  if (centerCount !== 1) throw new Error("引用图谱需要且只能有一个中心节点");

  const counts = new Map<string, number>();
  for (const node of nodes) {
    if (node.groupId) counts.set(node.groupId, (counts.get(node.groupId) ?? 0) + 1);
  }
  const groups: CitationGraphGroup[] = groupsIn
    .filter((group) => (counts.get(group.id) ?? 0) > 0)
    .map((group) => ({
      id: group.id,
      label: group.label,
      color: colorByGroup.get(group.id) ?? citationGroupColor("slate", 0),
      count: counts.get(group.id) ?? 0,
    }));

  const center = nodes.find((node) => node.role === "center");
  if (!center) throw new Error("引用图谱缺少中心节点");
  const edges = nodes
    .filter((node) => node.id !== center.id)
    .map((node) => ({ source: center.id, target: node.id }));

  const coverage = record(map.coverage);
  return {
    paperId, groups, nodes, edges,
    coverage: coverage ? {
      status: coverage.status === "complete" ? "complete" : "partial",
      noteZh: requiredString(coverage.noteZh, "coverage.noteZh"),
      totalReferences: typeof coverage.totalReferences === "number" ? coverage.totalReferences : undefined,
      includedReferences: edges.length,
    } : undefined,
  };
}

function readSource(raw: unknown): CitationGraphNode["source"] {
  if (raw === undefined) return undefined; // Existing, manually curated maps remain valid.
  const source = record(raw);
  if (!source || !Array.isArray(source.pages) || !source.pages.length ||
      source.pages.some((page) => !Number.isInteger(page) || page < 1)) {
    throw new Error("引用图谱来源页码格式不正确");
  }
  return { pages: [...new Set(source.pages as number[])], reference: requiredString(source.reference, "source.reference") };
}

/** Initial ring, grouped by citation role. The simulation moves nodes from here. */
export function placeCitationNodes(map: CitationGraphData, width: number, height: number): PlacedCitationNode[] {
  const cx = width / 2;
  const cy = height / 2;
  if (map.mode === "topic") {
    // A sunflower keeps large networks evenly spaced before force relaxation.
    const sorted = [...map.nodes].sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0) || a.id.localeCompare(b.id));
    return sorted.map((node, index) => {
      const angle = index * Math.PI * (3 - Math.sqrt(5));
      const radius = 34 * Math.sqrt(index);
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      return { ...node, x, y, homeX: x, homeY: y };
    });
  }
  const cited = map.nodes.filter((node) => node.role !== "center");
  const members = new Map<string, CitationGraphNode[]>();
  for (const node of cited) {
    const key = node.groupId ?? "";
    const list = members.get(key) ?? [];
    list.push(node);
    members.set(key, list);
  }
  const active = map.groups.filter((group) => (members.get(group.id)?.length ?? 0) > 0);
  const total = Math.max(cited.length, 1);
  const radius = Math.max(Math.min(width, height) * 0.34, 26 * Math.sqrt(total));
  const homes = new Map<string, { x: number; y: number }>();
  let cursor = -Math.PI / 2;
  for (const group of active) {
    const list = members.get(group.id) ?? [];
    const span = (list.length / total) * Math.PI * 2;
    const gap = Math.min(0.14, span * 0.2);
    const usable = Math.max(span - gap, 0.04);
    const start = cursor + gap / 2;
    list.forEach((node, index) => {
      const t = list.length === 1 ? 0.5 : index / (list.length - 1);
      const angle = start + usable * t;
      const band = radius * (0.8 + (index % 3) * 0.13);
      homes.set(node.id, { x: cx + Math.cos(angle) * band, y: cy + Math.sin(angle) * band });
    });
    cursor += span;
  }
  return map.nodes.map((node) => {
    const home = node.role === "center" ? { x: cx, y: cy } : (homes.get(node.id) ?? { x: cx, y: cy });
    return { ...node, x: home.x, y: home.y, homeX: home.x, homeY: home.y };
  });
}

/** Area grows with incoming citations; zero-citation works remain visible. */
export function citationNodeRadius(node: CitationGraphNode): number {
  if (node.citationCount !== undefined) return Math.sqrt(36 + 64 * Math.max(0, node.citationCount));
  return node.role === "center" ? 20 : 8;
}
