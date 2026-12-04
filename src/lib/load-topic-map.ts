import { papers, topicOptions } from './papers';
import { getCitationMap } from './load-citation-map';
import { buildTopicMap, type TopicGraphData } from './topic-map';
import type { CitationGraphData } from './citation-map';

// Server-only process cache, rebuilt when a new application process starts.
let maps: CitationGraphData[] | undefined;
const topics = new Map<string, TopicGraphData>();
export function getTopicMap(topic: string | null): TopicGraphData | null {
  if (topic !== null && !topicOptions.some(option => option.value === topic)) return null;
  const cacheKey = topic ?? '\u0000all';
  const cached = topics.get(cacheKey);
  if (cached) return cached;
  maps ??= papers.map(paper => getCitationMap(paper.id)).filter((map): map is CitationGraphData => map !== null);
  const graph = buildTopicMap(topic ?? '全部主题', topic === null ? papers : papers.filter(paper => paper.topic === topic), maps, papers);
  topics.set(cacheKey, graph);
  return graph;
}
