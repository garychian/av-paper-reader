import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findPaperForCitation, papers, referencePapers, seedPapers } from './papers';
import { getCitationMap } from './load-citation-map';
import { buildTopicMap } from './topic-map';

describe('high-frequency reference collection', () => {
  it('keeps the seed library and stable unique ids while expanding the collection', () => {
    assert.equal(seedPapers.length, 92);
    assert.equal(papers.length, seedPapers.length + referencePapers.length);
    assert.equal(new Set(papers.map(p => p.id)).size, papers.length);
    const ids = referencePapers.map(p => p.arxiv_id).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, 'official arXiv records must not be duplicated');
  });
  it('admits only references cited by at least three different original papers', () => {
    const seedIds = new Set(seedPapers.map(p => p.id));
    for (const paper of referencePapers) {
      const imported = paper.referenceImport!;
      const sources = new Set(imported.citedBy.map(source => source.paperId));
      assert.ok(sources.size > 2, paper.title);
      assert.equal(imported.citationCount, sources.size, paper.id);
      assert.equal(imported.citedBy.length, sources.size, 'a repeated bibliography entry counts once');
      assert.ok([...sources].every(id => seedIds.has(id)));
      assert.equal(paper.abstract_zh, '', 'no synthetic translation placeholder');
      for (const source of imported.citedBy) {
        assert.ok(source.pages.every(page => Number.isInteger(page) && page > 0));
      }
    }
  });
  it('opens verified bibliography aliases as the same library paper', () => {
    for (const paper of referencePapers) {
      for (const alias of paper.citationAliases ?? []) {
        assert.equal(findPaperForCitation(alias.title, alias.year)?.id, paper.id, `${paper.id}: ${alias.title} (${alias.year})`);
      }
    }
  });
  it('uses the verified year when an arXiv identifier was misread as a publication year', () => {
    const gpt3 = referencePapers.find(p => p.arxiv_id === '2005.14165');
    assert.ok(gpt3);
    assert.equal(gpt3.year, 2020);
    assert.ok(gpt3.citationAliases?.some(alias => alias.year === 2005), 'retain the original citation for traceable graph links');
  });
  it('retains actual outgoing evidence and does not fabricate a new paper citation map', () => {
    for (const paper of referencePapers) assert.equal(getCitationMap(paper.id), null);
    const maps = seedPapers.map(p => getCitationMap(p.id)!);
    const graph = buildTopicMap('original citations', seedPapers, maps, papers);
    const importedIds = new Set(referencePapers.map(p => p.id));
    assert.ok(graph.nodes.some(node => node.libraryId && importedIds.has(node.libraryId)), 'new references link from the existing graph');
    assert.ok(graph.edges.every(edge => seedPapers.some(p => p.id === edge.source)));
    for (const paper of referencePapers) {
      const node = graph.nodes.find(node => node.libraryId === paper.id);
      assert.ok(node, `${paper.id}: missing from source graph`);
      assert.equal(node.citationCount, paper.referenceImport?.citationCount, `${paper.id}: graph and collection counts differ`);
    }
  });
});
