"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PdfViewer } from "@/components/pdf-viewer";
import { Button } from "@/components/ui/button";
import { pageMapFromText, translationPageForOriginal } from "@/lib/page-sync";

import { CloseReading, type Passage } from "./close-reading";

type Status = { available: boolean; type?: "pdf" | "text" };
type Kind = "pdf" | "translation";

export function FullTextReader({ paperId, hasSource }: { paperId: string; hasSource: boolean }) {
  const [status, setStatus] = useState<Record<Kind, Status>>({ pdf: { available: false }, translation: { available: false } });
  const [loading, setLoading] = useState(true);
  const [reading,setReading]=useState(false);
  const [passage,setPassage]=useState<Passage|null>(null);
  const [originalPdf,setOriginalPdf]=useState<PDFDocumentProxy|null>(null);
  const [matched,setMatched]=useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState(0);
  const [pages, setPages] = useState<Record<Kind, number>>({ pdf: 1, translation: 1 });
  const [originalCount, setOriginalCount] = useState(0);
  const [translationDocument, setTranslationDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageMapping, setPageMapping] = useState<{ pages: Array<number | null>; inferred: boolean } | null>(null);
  const [mappingReady, setMappingReady] = useState(false);
  const [syncEnabled, setSyncEnabled] = useState(true);
  const pdfInput = useRef<HTMLInputElement>(null);
  const translationInput = useRef<HTMLInputElement>(null);
  const base = `/api/papers/${encodeURIComponent(paperId)}`;
  const originalLoaded = useCallback((doc: PDFDocumentProxy) => {const target = Number(new URLSearchParams(window.location.search).get("pdfPage"));
    if (Number.isInteger(target) && target > 0 && target <= doc.numPages) {
      setPages(current => ({ ...current, pdf: target }));
    }
    setOriginalPdf(doc);setOriginalCount(doc.numPages);setMatched(doc.fingerprints[0]==="28eb69c939ce5feaa8e19346281b033c");}, []);
  const translationLoaded = useCallback((doc: PDFDocumentProxy) => setTranslationDocument(doc), []);

  useEffect(() => {
    if (!translationDocument || !originalCount) return;
    let cancelled = false;
    void (async () => {
      try {
        const texts: string[] = [];
        for (let page = 1; page <= translationDocument.numPages; page++) {
          const content = await (await translationDocument.getPage(page)).getTextContent();
          if (cancelled) return;
          texts.push(content.items.map((item) => "str" in item ? item.str : "").join(""));
        }
        const marked = pageMapFromText(texts, originalCount);
        if (!cancelled) {
          const hasMarkers = texts.some((text) => /原论文第\s*\d+\s*页/.test(text));
          setPageMapping(marked ? { pages: marked, inferred: false } : !hasMarkers && translationDocument.numPages === originalCount ? { pages: texts.map((_, i) => i + 1), inferred: true } : null);
          setMappingReady(true);
        }
      } catch { if (!cancelled) { setPageMapping(null); setMappingReady(true); } }
    })();
    return () => { cancelled = true; };
  }, [translationDocument, originalCount]);

  function changePage(kind: Kind, page: number) {
    setPages((current) => {
      const next = { ...current, [kind]: page };
      if (syncEnabled && pageMapping) {
        const other = kind === "pdf" ? translationPageForOriginal(pageMapping.pages, page) : pageMapping.pages[page - 1];
        if (other != null) next[kind === "pdf" ? "translation" : "pdf"] = other;
      }
      return next;
    });
  }

  useEffect(() => {
    if (!focusMode) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setFocusMode(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", onKeyDown); };
  }, [focusMode]);

  const refresh = useCallback(async () => {
    const [pdf, translation] = await Promise.all(
      (["pdf", "translation"] as const).map(async (kind) => {
        const response = await fetch(`${base}/${kind}/status`, { cache: "no-store" });
        if (!response.ok) throw new Error("无法读取本地文件状态");
        return response.json() as Promise<Status>;
      }),
    );
    setStatus({ pdf, translation });
  }, [base]);

  useEffect(() => {
    let active = true;
    Promise.all((["pdf", "translation"] as const).map(async (kind) => {
      const response = await fetch(`${base}/${kind}/status`, { cache: "no-store" });
      if (!response.ok) throw new Error("无法读取本地文件状态");
      return response.json() as Promise<Status>;
    })).then(([pdf, translation]) => { if (active) setStatus({ pdf, translation }); })
      .catch(() => { if (active) setMessage("无法读取本地文件状态，请检查服务是否已重启。 "); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [base]);

  async function run(kind: Kind, body?: BodyInit, method = "POST", headers?: HeadersInit) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${base}/${kind}`, { method, body, headers });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "操作失败，请重试。 ");
      }
      await refresh();
      setPages({ pdf: 1, translation: 1 });
      setPageMapping(null);
      setMappingReady(false);
      setTranslationDocument(null);
      setOriginalCount(0);
      setReading(false);setMatched(false);setOriginalPdf(null);setPassage(null);
      setVersion((n) => n + 1);
      setMessage(method === "DELETE" ? "已删除本地文件。" : "文件已保存到本地。 ");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "操作失败，请重试。 ");
    } finally { setBusy(false); }
  }

  function upload(kind: Kind, file?: File) {
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    void run(kind, data);
  }

  return (
    <section id="full-text" style={{scrollMarginTop:88}} className={focusMode ? "fixed inset-0 z-50 flex flex-col bg-background p-3 sm:p-4" : "mt-8"} aria-labelledby="full-text-heading">
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <h2 id="full-text-heading" className="font-serif text-2xl">全文阅读</h2>
        <Button size="sm" variant="outline" aria-pressed={showTranslation} onClick={() => {setReading(false);setShowTranslation((value) => !value)}}>{showTranslation ? "隐藏译文" : "显示译文"}</Button>
        {status.pdf.available && <Button size="sm" variant={reading?"default":"outline"} aria-pressed={reading} onClick={()=>{setShowTranslation(false);setReading(!reading);setPassage(null);}}>{reading?"关闭精读":"精读"}</Button>}
        <Button size="sm" variant="outline" aria-pressed={focusMode} onClick={() => { if (!focusMode && !reading) setShowTranslation(true); setFocusMode((value) => !value); }}>{focusMode ? "退出铺满窗口" : "铺满窗口"}</Button>
        {showTranslation && status.pdf.available && status.translation.type === "pdf" && <Button size="sm" variant="outline" disabled={!pageMapping} aria-pressed={syncEnabled && !!pageMapping} onClick={() => { if (!syncEnabled && pageMapping) { const translated = translationPageForOriginal(pageMapping.pages, pages.pdf); if (translated !== null) setPages((current) => ({ ...current, translation: translated })); } setSyncEnabled((value) => !value); }}>{syncEnabled && pageMapping ? "同步翻页：开" : "同步翻页：关"}</Button>}
      </div>
      {showTranslation && status.translation.available && <p className="mt-2 shrink-0 text-xs text-muted-foreground" role="status">{status.translation.type !== "pdf" ? "文本译文不支持按页同步。" : !mappingReady ? "正在检查原文与译文的页码对应…" : !pageMapping ? "未找到可靠的页码对应，暂不能自动同步。" : !syncEnabled ? "同步翻页已关闭，两侧可以独立翻页。" : translationPageForOriginal(pageMapping.pages, pages.pdf) === null ? `原文第 ${pages.pdf} 页暂无对应译文。` : pageMapping.inferred ? "按相同页码同步，请核对两份 PDF 的分页是否一致。" : "按译文中的原文页码同步；译文续页可单独翻阅。"}</p>}
      {!focusMode && <p className="mt-2 text-sm text-muted-foreground">原文和译文保存在本机。中文全文需自行导入，支持 PDF 或 UTF-8 文本；现有摘要译文不会自动变成全文译文。</p>}
      {message && <p role="status" className="mt-3 text-sm">{message}</p>}
      {loading ? <p className="mt-4 text-sm">正在检查本地文件…</p> : (
        <div className={`mt-4 grid gap-4 ${focusMode ? "min-h-0 flex-1 overflow-y-auto md:overflow-hidden" : ""} ${reading ? "md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]" : showTranslation ? (focusMode ? "md:grid-cols-2" : "lg:grid-cols-2") : ""}`}>
          {(showTranslation ? ["pdf", "translation"] as const : ["pdf"] as const).map((kind) => {
            const original = kind === "pdf";
            const input = original ? pdfInput : translationInput;
            return (
              <article key={kind} className={`min-w-0 rounded-2xl border border-border bg-card p-4 ${focusMode ? "flex min-h-[480px] flex-col md:min-h-0" : ""}`}>
                <h3 className="font-serif text-lg">{original ? "PDF 原文" : "中文全文译文"}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{status[kind].available ? "已保存在本地" : "尚未保存"}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {original && hasSource && <Button size="sm" disabled={busy} onClick={() => void run("pdf", JSON.stringify({ action: "download" }), "POST", { "Content-Type": "application/json" })}>从来源保存 PDF</Button>}
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>{status[kind].available ? "替换文件" : "导入文件"}</Button>
                  <input ref={input} type="file" accept={original ? ".pdf,application/pdf" : ".pdf,.txt,application/pdf,text/plain"} className="hidden" onChange={(event) => { upload(kind, event.target.files?.[0]); event.target.value = ""; }} />
                  {status[kind].available && <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (window.confirm(`确定删除本地${original ? "原文 PDF" : "中文译文"}吗？`)) void run(kind, undefined, "DELETE"); }}>删除</Button>}
                </div>
                {status[kind].available ? (
                  status[kind].type === "text" ? <iframe key={`${kind}-${version}`} title="中文全文译文" src={`${base}/${kind}?v=${version}`} className={`mt-4 w-full rounded border border-border bg-white ${focusMode ? "min-h-[300px] flex-1 md:min-h-0" : "h-[70vh] min-h-[480px]"}`} /> : <PdfViewer key={`${kind}-${version}`} label={original ? "论文 PDF 原文" : "中文全文译文"} url={`${base}/${kind}?v=${version}`} fill={focusMode} passage={original && reading ? passage : null} page={pages[kind]} onPageChange={(page) => {setPassage(null);changePage(kind, page)}} onDocument={original ? originalLoaded : translationLoaded} />
                ) : <p className="mt-5 text-sm text-muted-foreground">{original ? "从论文来源保存，或导入已有 PDF。" : "导入已有中文译文后即可在此阅读。"}</p>}
              </article>
            );
          })}
          {reading && <CloseReading pdf={originalPdf} page={pages.pdf} jump={n=>{setPassage(null);changePage("pdf",n)}} paperId={paperId} curated={matched && paperId==="p26"} locate={p=>{setPassage({...p});changePage("pdf",p.page)}} viewNotes={()=>{setFocusMode(false);requestAnimationFrame(()=>document.querySelector('section[aria-label="我的阅读笔记"]')?.scrollIntoView())}}/>}
        </div>
      )}
    </section>
  );
}
