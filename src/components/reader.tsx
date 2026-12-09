"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { CitationGraphSection } from "@/components/citation-graph";
import { PaperNotes } from "@/components/paper-notes";
import { FullTextReader } from "@/components/full-text-reader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CitationGraphData } from "@/lib/citation-map";
import { getPaper, paperLinks } from "@/lib/papers";
import { READING_STORAGE_KEY } from "@/lib/prefs";
import type { Paper, PaperBrief } from "@/lib/types";
import { cn } from "cn";

const READING_EVENT = "driving-paper-reading-mode-change";

function subscribeReading(onStoreChange: () => void) {
  window.addEventListener(READING_EVENT, onStoreChange);
  return () => window.removeEventListener(READING_EVENT, onStoreChange);
}

function readReading() {
  return localStorage.getItem(READING_STORAGE_KEY) ?? "both";
}

type View = "both" | "zh" | "en";

function BriefLink({ paper, label }: { paper: PaperBrief; label?: string }) {
  return (
    <Link href={`/papers/${paper.id}`} className="group block rounded-xl border border-border bg-card px-3 py-2 hover:border-translation/50">
      {label ? <span className="text-xs text-muted-foreground">{label}</span> : null}
      <span className="mt-0.5 block text-sm leading-5 font-medium group-hover:text-translation">{paper.title_zh}</span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {paper.venue} · {paper.date}
      </span>
    </Link>
  );
}

function AbstractPane({
  kind,
  text,
}: {
  kind: "en" | "zh";
  text: string;
}) {
  const translation = kind === "zh";
  return (
    <article className={cn("rounded-2xl border p-4 sm:p-5", translation ? "translation-panel" : "border-border bg-card")}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-serif text-lg">{translation ? "中文译文" : "原文摘要"}</h2>
        <Badge variant={translation ? "default" : "outline"}>{!text ? "尚未提供" : translation ? "数据集提供 · 忠实译文" : "英文原文"}</Badge>
      </div>
      {translation && text ? (
        <p className="mb-3 text-xs leading-5 text-muted-foreground">引用请以英文原文为准。译文随论文数据提供。</p>
      ) : null}
      <p className="reading-copy whitespace-pre-wrap">{text || (translation ? "尚未制作中文译文。可以在全文阅读中导入已有译文。" : "尚未获取原文摘要，请阅读 PDF 原文或打开论文来源。")}</p>
    </article>
  );
}

export function Reader({
  paper,
  newer,
  older,
  related,
  citationMap,
}: {
  paper: Paper;
  newer: PaperBrief | null;
  older: PaperBrief | null;
  related: PaperBrief[];
  citationMap: CitationGraphData | null;
}) {
  const storedView = useSyncExternalStore(subscribeReading, readReading, () => "both");
  const view: View = storedView === "zh" || storedView === "en" ? storedView : "both";
  const links = paperLinks(paper).filter((link) => !link.label.includes("PDF"));

  function chooseView(next: View) {
    localStorage.setItem(READING_STORAGE_KEY, next);
    window.dispatchEvent(new Event(READING_EVENT));
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <article>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/" className="text-muted-foreground hover:text-foreground">
            ← 返回文库
          </Link>
          <div className="flex flex-wrap gap-2">
            {newer ? (
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/papers/${newer.id}`} />}>
                较新一篇
              </Button>
            ) : null}
            {older ? (
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/papers/${older.id}`} />}>
                较旧一篇
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Badge variant="secondary">{paper.topic}</Badge>
          {paper.topic_secondary ? <Badge variant="outline">{paper.topic_secondary}</Badge> : null}
          <Badge variant="outline">{paper.venue}</Badge>
          <Badge variant="outline">{paper.year}</Badge>
        </div>

        <h1 className="mt-4 font-serif text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">{paper.title_zh}</h1>
        {paper.title !== paper.title_zh ? <p className="mt-3 text-lg leading-7 text-foreground/80">{paper.title}</p> : null}
        <p className="mt-4 text-sm leading-6 text-muted-foreground">{paper.authors}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {paper.venue} · {paper.date}
          {paper.arxiv_id ? ` · arXiv:${paper.arxiv_id}` : ""}
          {paper.source ? ` · 来源 ${paper.source}` : ""}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {links.map((link) => (
            <Button key={link.label} variant="outline" size="sm" nativeButton={false} render={<a href={link.href} target="_blank" rel="noreferrer" />}>
              {link.label}
            </Button>
          ))}
        </div>

        <FullTextReader paperId={paper.id} hasSource={Boolean(paper.pdf_url || paper.official_pdf_url)} />
        <PaperNotes paperId={paper.id} />

        {paper.referenceImport ? <aside className="mt-6 rounded-2xl border border-border bg-card px-4 py-3">
          <p className="text-sm font-medium">从引用图谱收录 · 被原始文库 {paper.referenceImport.citationCount} 篇不同论文引用</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">书目与原文来源已尽可能核对；尚未自动制作中文全文译文。新增论文自己的参考文献尚未扩展为图谱。</p>
          {paper.referenceImport.pdfNote ? <p className="mt-2 text-sm">{paper.referenceImport.pdfNote}</p> : null}
          <details className="mt-3 text-sm"><summary className="cursor-pointer">查看哪些论文引用了它</summary>
            <ul className="mt-2 space-y-2">{paper.referenceImport.citedBy.map((source) => <li key={source.paperId}>
              <Link className="underline underline-offset-4" href={`/papers/${source.paperId}#citation-graph-heading`}>{getPaper(source.paperId)?.title_zh ?? source.paperId}</Link>
              {source.pages.length ? <span className="text-xs text-muted-foreground"> · 原 PDF 第 {source.pages.join("、")} 页</span> : null}
            </li>)}</ul>
          </details>
        </aside> : <aside className="mt-6 rounded-2xl border border-translation/30 bg-translation-soft px-4 py-3">
          <p className="text-xs font-medium text-translation">一句话要点 · 数据集提供</p>
          <p className="mt-1 text-base leading-7">{paper.key_idea_zh}</p>
        </aside>}

        {paper.summary_zh ? (
          <aside className="mt-4 rounded-2xl border border-border bg-card px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">数据集摘要 · 随论文提供</p>
            <p className="reading-copy mt-2 whitespace-pre-wrap">{paper.summary_zh}</p>
          </aside>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="阅读语言">
          {(
            [
              ["both", "中英对照"],
              ["zh", "只看中文"],
              ["en", "只看英文"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={view === value ? "default" : "outline"}
              aria-pressed={view === value}
              onClick={() => chooseView(value)}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className={cn("mt-4 grid gap-4", view === "both" && "lg:grid-cols-2")}>
          {view !== "zh" ? (
            <div className={view === "both" ? "order-2 lg:order-1" : undefined}>
              <AbstractPane kind="en" text={paper.abstract} />
            </div>
          ) : null}
          {view !== "en" ? (
            <div className={view === "both" ? "order-1 lg:order-2" : undefined}>
              <AbstractPane kind="zh" text={paper.abstract_zh} />
            </div>
          ) : null}
        </div>

        <CitationGraphSection map={citationMap} />

        {related.length > 0 ? (
          <section className="mt-8">
            <h2 className="font-serif text-xl">同主题</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {related.map((item) => (
                <BriefLink key={item.id} paper={item} />
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-8 flex flex-wrap gap-2">
          {newer ? <BriefLink paper={newer} label="较新一篇" /> : null}
          {older ? <BriefLink paper={older} label="较旧一篇" /> : null}
        </div>
      </article>
    </div>
  );
}
