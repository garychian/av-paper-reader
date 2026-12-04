import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildTopicMap } from './topic-map';
import { getTopicMap } from './load-topic-map';
import { papers, topicOptions } from './papers';
import type { Paper } from './types';
import type { CitationGraphData, CitationGraphNode } from './citation-map';
import { citationNodeRadius, placeCitationNodes } from './citation-map';
const paper = (id: string, title = id, year = 2026) => ({ id, title, year, authors: 'Author', venue: 'Venue', topic: 'Topic' }) as Paper;
const reference = (id: string, title: string, year = 2025): CitationGraphNode => ({ id, title, label: title, year, authors: 'Author', venue: 'Venue', role: 'cited', groupId: 'r', source: { pages: [5], reference: title } });
const map = (id: string, references: CitationGraphNode[]): CitationGraphData => ({ paperId: id, groups: [], nodes: [{ ...reference(id, id, 2026), role: 'center' }, ...references], edges: references.map(node => ({ source: id, target: node.id })) });

describe('topic citation aggregation', () => {
  it('gives higher incoming counts larger areas while keeping uncited papers visible', () => {
    const counts = [0, 1, 2, 10, 92];
    const radii = counts.map(citationCount => citationNodeRadius({ ...reference('r', 'Paper'), citationCount }));
    assert.ok(radii[0] >= 4);
    for (let index = 1; index < counts.length; index++) {
      assert.ok(radii[index] > radii[index - 1]);
      assert.ok(Math.PI * radii[index] ** 2 > Math.PI * radii[index - 1] ** 2);
    }
    // The zero-count baseline must not give older, independent paper maps a new scale.
    assert.equal(citationNodeRadius(reference('r', 'Paper')), 8);
    assert.equal(citationNodeRadius({ ...reference('r', 'Paper'), role: 'center' }), 20);
  });
  it('lays out topic papers without overlapping initial positions or imposing a center role', () => {
    const graph = buildTopicMap('Topic', [paper('a'), paper('b'), paper('c')], [map('a', [reference('r', 'Other')])]);
    const placed = placeCitationNodes(graph, 800, 600);
    assert.equal(placed.length, graph.nodes.length);
    assert.equal(new Set(placed.map(node => `${node.x}/${node.y}`)).size, graph.nodes.length);
    assert.ok(placed.every(node => Number.isFinite(node.x) && Number.isFinite(node.y) && node.role !== 'center'));
  });
  it('merges title typography variants and counts each distinct source once', () => {
    const graph = buildTopicMap('Topic', [paper('a'), paper('b'), paper('c')], [
      map('a', [reference('x', 'Shared  work'), reference('y', 'Shared work')]),
      map('b', [reference('z', 'SHARED work')]),
    ]);
    assert.equal(graph.nodes.length, 4);
    assert.equal(graph.edges.length, 2);
    assert.equal(graph.nodes.find(node => node.role === 'cited')?.citationCount, 2);
    assert.equal(graph.nodes.find(node => node.id === 'c')?.citationCount, 0);
    assert.equal(graph.mappedPaperCount, 2);
    assert.deepEqual(graph.edges[0].sourcePages, [5]);
    assert.equal(graph.coverage?.status, 'partial');
  });
  it('links an exact library title/year to its existing node and excludes unrelated outgoing maps', () => {
    const selected = [paper('a'), paper('b', 'Second paper', 2025)];
    const graph = buildTopicMap('Topic', selected, [map('a', [reference('r', 'Second paper')]), map('elsewhere', [reference('s', 'Unrelated')])]);
    assert.equal(graph.nodes.length, 2);
    assert.deepEqual(graph.edges.map(({source, target}) => [source, target]), [['a', 'b']]);
    assert.equal(graph.nodes.find(node => node.id === 'b')?.citationCount, 1);
    assert.equal(graph.nodes.find(node => node.id === 'b')?.role, 'paper');
  });
  it('keeps different years and punctuation-distinct titles separate and does not trust a wrong libraryId', () => {
    const cited = [reference('r', 'World-model'), reference('s', 'World model'), reference('t', 'World model', 2024)];
    cited[0].libraryId = 'a';
    const graph = buildTopicMap('Topic', [paper('a')], [map('a', cited)]);
    assert.equal(graph.nodes.length, 4);
    assert.equal(graph.edges.length, 3);
    assert.ok(graph.nodes.filter(node => node.role === 'cited').every(node => !node.libraryId));
  });
  it('never invents external outgoing relations and omits self references', () => {
    const source = map('a', [reference('r', 'a', 2026), reference('s', 'Other')]);
    source.edges.push({source:'s',target:'r'});
    const graph = buildTopicMap('Topic', [paper('a')], [source]);
    assert.equal(graph.edges.length, 1);
    assert.equal(graph.edges[0].source, 'a');
  });
  it('does not merge preprint years or guess between duplicate library records', () => {
    const source = paper('a');
    const graph = buildTopicMap('Topic', [source], [map('a', [reference('x', 'Same work', 2025), reference('y', 'Same work', 2026)])], [source, paper('b', 'Same work', 2026), paper('c', 'Same work', 2026)]);
    const cited = graph.nodes.filter(node => node.role === 'cited');
    assert.equal(cited.length, 2);
    assert.ok(cited.every(node => !node.libraryId));
    assert.deepEqual(cited.map(node => node.year).sort(), [2025, 2026]);
  });
  it('loads every real primary topic with all papers and consistent indegrees', () => {
    assert.equal(getTopicMap('not a topic'), null);
    for (const topic of topicOptions) {
      const graph = getTopicMap(topic.value)!;
      assert.equal(graph.sourcePaperCount, topic.count);
      assert.equal(graph.nodes.filter(node => node.role === 'paper').length, topic.count);
      const nodeIds = new Set(graph.nodes.map(node => node.id));
      const edges = new Set<string>();
      const indegree = new Map<string, number>();
      for (const edge of graph.edges) {
        assert.ok(nodeIds.has(edge.source) && nodeIds.has(edge.target));
        assert.ok(papers.some(paper => paper.id === edge.source && paper.topic === topic.value));
        const key = `${edge.source}/${edge.target}`;
        assert.ok(!edges.has(key)); edges.add(key);
        indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
      }
      for (const node of graph.nodes) assert.equal(node.citationCount, indegree.get(node.id) ?? 0);
    }
    assert.equal(getTopicMap(null)?.sourcePaperCount, papers.length);
  });
});
