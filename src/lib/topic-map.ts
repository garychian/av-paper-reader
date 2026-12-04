import { citationGroupColor, type CitationGraphData, type CitationGraphNode } from './citation-map';
import type { Paper } from './types';

export type TopicGraphData = CitationGraphData & {
  mode: 'topic';
  title: string;
  sourcePaperCount: number;
  mappedPaperCount: number;
};

/** Only typography, case and whitespace vary; keep punctuation separating words. */
export function normalizedCitationTitle(title: string): string {
  return title.normalize('NFKC').toLowerCase().replace(/[‐‑‒–—−]/g, '-').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
}

const keyFor = (title: string, year: number) => `${normalizedCitationTitle(title)}\u0000${year}`;

/** Only edges from the selected papers enter the network; external outgoing links are never inferred. */
export function buildTopicMap(topic: string, topicPapers: Paper[], maps: CitationGraphData[], libraryPapers: Paper[] = topicPapers): TopicGraphData {
  const libraryByKey = new Map<string, Paper[]>();
  for (const paper of libraryPapers) {
    for (const alias of [{ title: paper.title, year: paper.year }, ...(paper.citationAliases ?? [])]) {
      const key = keyFor(alias.title, alias.year);
      const matches = libraryByKey.get(key) ?? [];
      if (!matches.some(item => item.id === paper.id)) libraryByKey.set(key, [...matches, paper]);
    }
  }
  const selectedIds = new Set(topicPapers.map(paper => paper.id));
  const mapById = new Map(maps.map(map => [map.paperId, map]));
  const nodes = new Map<string, CitationGraphNode>();
  for (const paper of topicPapers) {
    nodes.set(paper.id, { id: paper.id, label: paper.title.split(':')[0], title: paper.title, authors: paper.authors,
      year: paper.year, venue: paper.venue, libraryId: paper.id, role: 'paper', groupId: 'collection', citationCount: 0 });
  }
  const edges: CitationGraphData['edges'] = [];
  const seenEdges = new Set<string>();
  const externalByKey = new Map<string, string>();
  let externalCount = 0;
  let mappedPaperCount = 0;
  let partial = false;
  for (const paper of topicPapers) {
    const map = mapById.get(paper.id);
    if (!map) { partial = true; continue; }
    mappedPaperCount++;
    if (map.coverage?.status !== 'complete') partial = true;
    const byId = new Map(map.nodes.map(node => [node.id, node]));
    const center = map.nodes.find(node => node.role === 'center');
    if (!center) { partial = true; continue; }
    for (const edge of map.edges) {
      if (edge.source !== center.id) continue;
      const cited = byId.get(edge.target);
      if (!cited || cited.role === 'center') continue;
      const key = keyFor(cited.title, cited.year);
      const candidates = libraryByKey.get(key) ?? [];
      // A title/year collision is ambiguous: don't guess which library record it is.
      const library = candidates.length === 1 ? candidates[0] : undefined;
      let target = library?.id ?? externalByKey.get(key);
      if (!target) { target = `reference:${++externalCount}`; externalByKey.set(key, target); }
      if (!nodes.has(target)) {
        nodes.set(target, { ...cited, id: target, libraryId: library?.id, role: 'cited', groupId: 'reference', citationCount: 0,
          // A merged work has many citing sources. Evidence belongs to each edge below.
          source: undefined, noteZh: undefined });
      }
      if (target === paper.id) continue;
      const edgeKey = `${paper.id}\u0000${target}`;
      if (seenEdges.has(edgeKey)) continue;
      seenEdges.add(edgeKey);
      edges.push({ source: paper.id, target, sourcePages: cited.source?.pages, sourceReference: cited.source?.reference });
      const node = nodes.get(target)!;
      node.citationCount = (node.citationCount ?? 0) + 1;
    }
  }
  const allNodes = [...nodes.values()];
  const groups = [
    { id: 'collection', label: '本主题论文', color: citationGroupColor('teal', 0), count: selectedIds.size },
    { id: 'reference', label: '引用文献', color: citationGroupColor('indigo', 0), count: allNodes.filter(node => node.groupId === 'reference').length },
  ].filter(group => group.count > 0);
  return { paperId: `topic:${topic}`, mode: 'topic', title: topic, sourcePaperCount: selectedIds.size, mappedPaperCount,
    groups, nodes: allNodes, edges, coverage: {
      status: partial ? 'partial' : 'complete', includedReferences: edges.length,
      noteZh: '节点大小表示该主题内有多少篇不同论文引用它，不是全网被引次数。仅展示已提取的直接引用；未解析的参考文献可能遗漏。',
    } };
}
