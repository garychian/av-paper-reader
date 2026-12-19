"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { coverageNote, papers, topicOptions, venueOptions, yearOptions } from "@/lib/papers";
import { matchesQuery, settleQueryWrite, sortDateKey } from "@/lib/search";
import type { Paper } from "@/lib/types";
import { cn } from "cn";

const sorts = [
  { value: "new", label: "最新" },
  { value: "old", label: "最早" },
  { value: "title", label: "标题" },
] as const;

function applyParam(next: URLSearchParams, key: string, value: string) {
  const empty = value === "" || (key === "sort" && value === "new");
  if (empty) next.delete(key);
  else next.set(key, value);
}

export function Library() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.toString();
  const [seenQuery, setSeenQuery] = useState(urlQuery);
  const [queryText, setQueryText] = useState(searchParams.get("q") ?? "");
  const [book, setBook] = useState({ intended: urlQuery, inflight: [] as string[] });
  const paramsRef = useRef(urlQuery);
  const queryTextRef = useRef(queryText);
  const queryTimer = useRef<number | null>(null);
  if (urlQuery !== seenQuery) {
    setSeenQuery(urlQuery);
    const settled = settleQueryWrite(urlQuery, book.intended, book.inflight);
    const inflightChanged =
      settled.inflight.length !== book.inflight.length ||
      settled.inflight.some((item, index) => item !== book.inflight[index]);
    if (settled.adopt !== null || inflightChanged) {
      setBook({ intended: settled.adopt ?? book.intended, inflight: settled.inflight });
    }
    if (settled.adopt !== null) setQueryText(new URLSearchParams(settled.adopt).get("q") ?? "");
  }
  const topic = searchParams.get("topic") ?? "";
  const collection = searchParams.get("collection") ?? "";
  const year = searchParams.get("year") ?? "";
  const venue = searchParams.get("venue") ?? "";
  const sort = searchParams.get("sort") ?? "new";
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    paramsRef.current = book.intended;
    queryTextRef.current = queryText;
  }, [book.intended, queryText]);

  useEffect(() => {
    return () => {
      if (queryTimer.current) window.clearTimeout(queryTimer.current);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
      event.preventDefault();
      document.getElementById("library-search")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function push(next: URLSearchParams) {
    const query = next.toString();
    if (query === paramsRef.current) return;
    paramsRef.current = query;
    setBook((current) => ({ intended: query, inflight: [...current.inflight, query] }));
    router.replace(query ? `/?${query}` : "/", { scroll: false });
  }

  function update(key: string, value: string) {
    if (queryTimer.current) {
      window.clearTimeout(queryTimer.current);
      queryTimer.current = null;
    }
    const next = new URLSearchParams(paramsRef.current);
    if (key !== "q") applyParam(next, "q", queryTextRef.current);
    applyParam(next, key, value);
    if (key === "q") {
      queryTextRef.current = value;
      setQueryText(value);
    }
    push(next);
  }

  function onQueryChange(value: string) {
    queryTextRef.current = value;
    setQueryText(value);
    if (queryTimer.current) window.clearTimeout(queryTimer.current);
    queryTimer.current = window.setTimeout(() => {
      queryTimer.current = null;
      const next = new URLSearchParams(paramsRef.current);
      applyParam(next, "q", value);
      push(next);
    }, 120);
  }

  function clearFilters() {
    if (queryTimer.current) {
      window.clearTimeout(queryTimer.current);
      queryTimer.current = null;
    }
    queryTextRef.current = "";
    setQueryText("");
    push(new URLSearchParams());
  }

  const filtered = useMemo(() => {
    const rows = papers.filter((paper) => {
      if (collection === "references" && !paper.referenceImport) return false;
      if (collection === "seed" && paper.referenceImport) return false;
      if (topic && paper.topic !== topic) return false;
      if (year && String(paper.year) !== year) return false;
      if (venue && paper.venue !== venue) return false;
      if (!matchesQuery(paper, queryText)) return false;
      return true;
    });
    rows.sort((a, b) => comparePapers(a, b, sort));
    return rows;
  }, [collection, queryText, sort, topic, venue, year]);

  const hasFilters = Boolean(collection || queryText || topic || year || venue || sort !== "new");

  const filters = (
    <div className="grid gap-5">
      <fieldset>
        <legend className="text-xs font-medium tracking-wide text-muted-foreground">主题</legend>
        <div className="mt-2 grid gap-1">
          <FilterButton pressed={!topic} onClick={() => update("topic", "")} label="全部主题" />
          {topicOptions.map((item) => (
            <FilterButton
              key={item.value}
              pressed={topic === item.value}
              onClick={() => update("topic", topic === item.value ? "" : item.value)}
              label={item.value}
              count={item.count}
            />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-xs font-medium tracking-wide text-muted-foreground">年份</legend>
        <div className="mt-2 flex flex-wrap gap-1">
          {yearOptions.map((item) => (
            <Button
              key={item.value}
              size="sm"
              variant={year === String(item.value) ? "default" : "outline"}
              aria-pressed={year === String(item.value)}
              onClick={() => update("year", year === String(item.value) ? "" : String(item.value))}
            >
              {item.value}
              <span className="text-xs opacity-70">{item.count}</span>
            </Button>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-2 text-sm">
        <span className="text-xs font-medium tracking-wide text-muted-foreground">会议</span>
        <select
          value={venue}
          onChange={(event) => update("venue", event.target.value)}
          className="h-9 rounded-lg border border-input bg-card px-2 text-sm"
        >
          <option value="">全部会议</option>
          {venueOptions.map((item) => (
            <option key={item.value} value={item.value}>
              {item.value}（{item.count}）
            </option>
          ))}
        </select>
      </label>
      {hasFilters ? (
        <Button variant="ghost" size="sm" onClick={clearFilters}>
          清空筛选
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-auto pr-2">{filters}</div>
      </aside>
      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-semibold tracking-tight">文库</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {papers.length} 篇 · 含高频引用文献扩展
            </p>
          </div>
          <Button variant="outline" className="lg:hidden" onClick={() => setFiltersOpen(true)}>
            筛选
          </Button>
        </div>

        <Link href="/compare" className="mt-4 mr-2 inline-flex rounded-lg border border-primary bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">论文对比 →</Link>
        <Link
          href={topic ? `/topics/${encodeURIComponent(topic)}` : "/topics"}
          className="mt-4 inline-flex rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted"
        >
          {topic ? `查看「${topic}」主题图谱` : "按主题探索引用图谱"} →
        </Link>

        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="收录范围">
          {[["", "全部论文"], ["seed", "原始精选"], ["references", "新增引用论文"]].map(([value, label]) => <Button key={value} size="sm" variant={collection === value ? "default" : "outline"} aria-pressed={collection === value} onClick={() => update("collection", value)}>{label}</Button>)}
        </div>

        <label className="mt-5 grid gap-2" htmlFor="library-search">
          <span className="text-sm font-medium">搜索论文</span>
          <Input
            id="library-search"
            value={queryText}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="标题、作者、会议、arXiv 或要点"
            className="h-11 bg-card px-3 text-base md:text-base"
          />
          <span className="text-xs text-muted-foreground">按 / 聚焦搜索。多个词需要同时出现。</span>
        </label>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="排序">
          {sorts.map((item) => (
            <Button
              key={item.value}
              size="sm"
              variant={sort === item.value ? "default" : "outline"}
              aria-pressed={sort === item.value}
              onClick={() => update("sort", item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <p className="mt-5 text-sm text-muted-foreground">显示 {filtered.length} / {papers.length} 篇</p>

        {filtered.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border px-4 py-10 text-center">
            <p className="font-medium">没有符合条件的论文</p>
            <p className="mt-1 text-sm text-muted-foreground">缩短关键词，或清空筛选后再看。</p>
            {hasFilters ? (
              <Button className="mt-4" variant="outline" onClick={clearFilters}>
                清空筛选
              </Button>
            ) : null}
          </div>
        ) : (
          <ul className="mt-3 grid gap-3">
            {filtered.map((paper) => {
              return (
                <li key={paper.id}>
                  <Link
                    href={`/papers/${paper.id}`}
                    className="block rounded-2xl border border-border bg-card px-4 py-4 transition-colors hover:border-translation/40"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{paper.topic}</Badge>
                      {paper.referenceImport ? <Badge variant="outline">库内被引 {paper.referenceImport.citationCount} 次</Badge> : null}
                      {paper.topic_secondary ? <Badge variant="outline">{paper.topic_secondary}</Badge> : null}
                    </div>
                    <h2 className="mt-2 font-serif text-xl leading-snug font-semibold">{paper.title_zh}</h2>
                    {paper.title !== paper.title_zh ? <p className="mt-1 text-sm leading-6 text-foreground/75">{paper.title}</p> : null}
                    <p className="mt-2 line-clamp-1 text-xs text-muted-foreground">{paper.authors}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {paper.venue} · {paper.date}
                      {paper.arxiv_id ? ` · arXiv:${paper.arxiv_id}` : ""}
                    </p>
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-foreground/85">{paper.key_idea_zh}</p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <details className="mt-8 rounded-2xl border border-border bg-card px-4 py-3 text-sm leading-6 text-muted-foreground">
          <summary className="cursor-pointer font-medium text-foreground">关于这批论文</summary>
          <p className="mt-2">{coverageNote}</p>
        </details>
      </div>

      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="max-h-[85vh] overflow-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>筛选文库</DialogTitle>
            <DialogDescription>按主题、年份和会议缩小范围。</DialogDescription>
          </DialogHeader>
          {filters}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FilterButton({
  pressed,
  onClick,
  label,
  count,
}: {
  pressed: boolean;
  onClick: () => void;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm",
        pressed ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <span>{label}</span>
      {count !== undefined ? <span className="text-xs tabular-nums opacity-70">{count}</span> : null}
    </button>
  );
}

function comparePapers(a: Paper, b: Paper, sort: string) {
  if (sort === "title") return a.title.localeCompare(b.title);
  const direction = sort === "old" ? 1 : -1;
  const byDate = sortDateKey(a.date).localeCompare(sortDateKey(b.date));
  if (byDate !== 0) return byDate * direction;
  return a.title.localeCompare(b.title);
}
