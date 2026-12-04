import type { Metadata } from "next";
import Link from "next/link";
import { topicOptions } from "@/lib/papers";

export const metadata: Metadata = { title: "主题图谱" };

export default function TopicsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/" className="text-sm underline underline-offset-4">返回文库</Link>
      <h1 className="mt-5 font-serif text-3xl font-semibold">主题图谱</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
        按论文的主主题汇总引用关系。节点越大，表示被本主题收录的论文引用得越多；这里的计数来自本地论文库，并非全网被引次数。
      </p>
      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {topicOptions.map(({ value, count }) => (
          <Link key={value} href={`/topics/${encodeURIComponent(value)}`} className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
            <h2 className="font-serif text-xl font-semibold">{value}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{count} 篇收录论文</p>
            <p className="mt-4 text-sm font-medium">查看主题图谱 →</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
