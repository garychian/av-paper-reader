import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CitationGraph } from "@/components/citation-graph";
import { getTopicMap } from "@/lib/load-topic-map";
import { topicOptions } from "@/lib/papers";

export function generateStaticParams() {
  return topicOptions.map(({ value }) => ({ topic: value }));
}

function resolveTopic(segment: string): string {
  // Next can supply an encoded segment at runtime and a decoded value while prerendering.
  if (topicOptions.some(({ value }) => value === segment)) return segment;
  try {
    const decoded = decodeURIComponent(segment);
    if (topicOptions.some(({ value }) => value === decoded)) return decoded;
  } catch {
    // Malformed URL escapes are an unknown topic.
  }
  notFound();
}

export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }): Promise<Metadata> {
  const topic = resolveTopic((await params).topic);
  return { title: `${topic} · 主题图谱` };
}

export default async function TopicPage({ params }: { params: Promise<{ topic: string }> }) {
  const topic = resolveTopic((await params).topic);
  const map = getTopicMap(topic);
  if (!map) notFound();
  const ranking = [...map.nodes]
    .filter((node) => (node.citationCount ?? 0) > 0)
    .sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0) || a.title.localeCompare(b.title))
    .slice(0, 10);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/topics" className="text-sm underline underline-offset-4">← 所有主题</Link>
      <h1 className="mt-5 font-serif text-3xl font-semibold">{topic} · 引用图谱</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        {map.sourcePaperCount} 篇收录论文 · {map.mappedPaperCount} 篇已有引用图谱 · {map.nodes.length} 个论文节点 · {map.edges.length} 条引用关系
      </p>
      <p className="mt-2 max-w-4xl text-sm leading-6 text-muted-foreground">
        箭头从引用论文指向被引论文。节点越大，表示被本主题中不同收录论文引用的次数越多；这不是全网被引次数。未完整解析的参考文献可能使计数偏低，详见各篇论文的引用图谱。
      </p>
      <nav aria-label="切换主题" className="mt-5 flex flex-wrap gap-2">
        {topicOptions.map(({ value, count }) => (
          <Link key={value} href={`/topics/${encodeURIComponent(value)}`} aria-current={topic === value ? "page" : undefined} className={`rounded-lg border px-3 py-2 text-xs ${topic === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}>
            {value} · {count}
          </Link>
        ))}
      </nav>
      <section className="mt-6" aria-label={`${topic}主题引用网络`}>
        <CitationGraph key={topic} map={map} />
      </section>
      <section className="mt-8" aria-labelledby="topic-ranking-heading">
        <h2 id="topic-ranking-heading" className="font-serif text-2xl font-semibold">本主题被引较多的论文</h2>
        <p className="mt-2 text-xs text-muted-foreground">列出前 10 篇；上方图谱保留全部节点。计数相同时按题名排序。</p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {ranking.map((node, index) => (
            <li key={node.id} className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">{index + 1}. 本主题被引 {node.citationCount} 次 · {node.year}</p>
              <p className="mt-1 text-sm font-medium leading-6">
                {node.libraryId ? <Link href={`/papers/${node.libraryId}`} className="underline underline-offset-4">{node.title}</Link> : node.title}
              </p>
            </li>
          ))}
        </ol>
        {!ranking.length ? <p className="mt-3 text-sm text-muted-foreground">暂无可统计的引用记录。</p> : null}
      </section>
    </div>
  );
}
