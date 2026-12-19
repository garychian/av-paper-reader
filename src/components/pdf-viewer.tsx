"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PdfAnnotations } from "@/components/pdf-annotations";
import { Button } from "@/components/ui/button";

export function PdfViewer({ passage, url, label, fill = false, page, onPageChange, onDocument }: { passage?: import("./close-reading").Passage|null; url: string; label: string; fill?: boolean; page: number; onPageChange: (page: number) => void; onDocument: (document: PDFDocumentProxy) => void }) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageInput, setPageInput] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState("");
  const [annotationWarning, setAnnotationWarning] = useState("");
  const [sheet, setSheet] = useState<HTMLDivElement | null>(null);
  const textLayer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const renderDone = useRef<Promise<void>>(Promise.resolve());
  const lastPage = useRef(page);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy(): Promise<void> } | undefined;
    import("pdfjs-dist").then((pdfjs) => {
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = "/api/pdf-worker";
      const loading = pdfjs.getDocument(url);
      task = loading;
      return loading.promise.then((doc) => { if (!cancelled) { setDocument(doc); onDocument(doc); } });
    }).catch(() => { if (!cancelled) setError("PDF 加载失败，请检查文件是否完整。"); });
    return () => { cancelled = true; void task?.destroy(); };
  }, [url, onDocument]);

  useEffect(() => { viewport.current?.scrollTo({ top: 0 }); }, [page]);

  useEffect(() => {
    if (!document || !viewport.current) return;
    const element = viewport.current;
    const update = () => setWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [document]);

  useEffect(() => {
    if (!document || !width || !canvas.current) return;
    let cancelled = false;
    let renderTask: { cancel(): void; promise: Promise<void> } | undefined;
    const previous = renderDone.current;
    const work = (async () => {
      await previous.catch(() => {});
      if (cancelled || !canvas.current) return;
      const pdfPage = await document.getPage(page);
      if (cancelled || !canvas.current) return;
      const base = pdfPage.getViewport({ scale: 1 });
      const cssScale = Math.max(1, width - 32) / base.width * zoom / 100;
      const cssWidth = base.width * cssScale;
      const cssHeight = base.height * cssScale;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(16000000 / (cssWidth * cssHeight)));
      const renderViewport = pdfPage.getViewport({ scale: cssScale * pixelRatio });
      const element = canvas.current;
      const context = element.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      element.width = Math.ceil(renderViewport.width);
      element.height = Math.ceil(renderViewport.height);
      element.style.width = `${cssWidth}px`;
      element.style.height = `${cssHeight}px`;
      renderTask = pdfPage.render({ canvasContext: context, viewport: renderViewport });
      await renderTask.promise;
      if (cancelled || !textLayer.current) return;
      try {
      textLayer.current.replaceChildren();
      textLayer.current.style.setProperty("--scale-factor", String(cssScale));
      const { TextLayer } = await import("pdfjs-dist");
      const layer = new TextLayer({ textContentSource: await pdfPage.getTextContent(), container: textLayer.current, viewport: pdfPage.getViewport({scale: cssScale}) });
      await layer.render();
      if (!cancelled) setAnnotationWarning("");
      } catch {
        if (!cancelled) setAnnotationWarning("此页文字层加载失败，PDF 仍可阅读，暂时无法选字标注。");
      }
      if (!cancelled && page !== lastPage.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        element.animate([{ opacity: 0.65, transform: "translateX(8px)" }, { opacity: 1, transform: "translateX(0)" }], { duration: 180, easing: "ease-out" });
      }
      lastPage.current = page;
    })().catch((e) => { if (!cancelled && e?.name !== "RenderingCancelledException") setError("PDF 页面无法显示。"); });
    renderDone.current = work;
    return () => { cancelled = true; renderTask?.cancel(); };
  }, [document, page, width, zoom]);

  const marker=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!passage || passage.page!==page) return;
    let active=true;
    void renderDone.current.then(()=>{if(active)marker.current?.scrollIntoView({block:"center",inline:"nearest"});});
    return ()=>{active=false};
  },[passage,page,width,zoom,document]);

  function goToPage(next: number) {
    if (!document) return;
    const value = Number.isFinite(next) ? Math.min(document.numPages, Math.max(1, Math.trunc(next))) : page;
    setPageInput(null);
    onPageChange(value);
  }

  return <div className={`mt-4 ${fill ? "flex min-h-0 flex-1 flex-col" : ""}`} aria-label={label}>
    {error ? <p role="alert" className="text-sm">{error}</p> : !document ? <p className="text-sm">正在加载 PDF…</p> : <>
      {annotationWarning && <p role="status" className="mb-2 text-sm text-muted-foreground">{annotationWarning}</p>}
      <PdfAnnotations url={url} document={document} page={page} sheet={sheet} onPageChange={onPageChange} />
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="PDF 阅读工具">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => goToPage(page - 1)}>上一页</Button>
        <form className="flex items-center gap-1" onSubmit={(event) => { event.preventDefault(); goToPage(Number(pageInput ?? page)); }}>
          <label htmlFor={`page-${label}`}>第</label>
          <input id={`page-${label}`} aria-label={`${label}页码`} type="number" min="1" max={document.numPages} value={pageInput ?? String(page)} onChange={(event) => setPageInput(event.target.value)} onBlur={() => { if (pageInput !== null) goToPage(Number(pageInput)); }} className="h-7 w-16 rounded border border-input bg-background px-2 text-center" />
          <span>/ {document.numPages} 页</span>
          <Button size="sm" variant="outline" type="submit">跳转</Button>
        </form>
        <Button size="sm" variant="outline" disabled={page >= document.numPages} onClick={() => goToPage(page + 1)}>下一页</Button>
        <span className="mx-1 h-5 border-l border-border" aria-hidden="true" />
        <Button size="sm" variant="outline" aria-label="缩小" disabled={zoom <= 75} onClick={() => setZoom((value) => Math.max(75, value - 25))}>−</Button>
        <span aria-live="polite" className="min-w-10 text-center">{zoom}%</span>
        <Button size="sm" variant="outline" aria-label="放大" disabled={zoom >= 250} onClick={() => setZoom((value) => Math.min(250, value + 25))}>＋</Button>
        <Button size="sm" variant="outline" onClick={() => setZoom(100)}>适应宽度</Button>
      </div>
      <div className={`relative ${fill ? "min-h-[300px] flex-1 md:min-h-0" : "h-[80vh] min-h-[480px]"}`}>
      <div ref={viewport} className="h-full overflow-auto rounded-lg border border-border bg-neutral-200 p-4" tabIndex={0} aria-label={`${label}阅读区域`} onKeyDown={(event) => { if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return; if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); goToPage(page + (event.key === "ArrowRight" ? 1 : -1)); } }}>
        <div className="flex min-w-fit justify-center">
          <div ref={setSheet} className="relative shrink-0" style={{lineHeight: 0}}>
          <canvas ref={canvas} className="block max-w-none shrink-0 bg-white shadow-sm" aria-label={`${label}，第 ${page} 页`} />
          {passage?.page===page && <div ref={marker} aria-label={passage.label} className="pointer-events-none absolute z-10 rounded border-2 border-amber-600 bg-amber-300/15" style={{left:passage.box[0]+"%",top:passage.box[1]+"%",width:passage.box[2]+"%",height:passage.box[3]+"%"}}/>}
          <div ref={textLayer} className="pdf-text-layer" />
          </div>
        </div>
      </div>
      <button type="button" aria-label={`${label}上一页`} title="上一页" disabled={page <= 1} onClick={() => goToPage(page - 1)} className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full border border-border bg-background/90 px-2 py-3 text-xl shadow disabled:opacity-30">‹</button>
      <button type="button" aria-label={`${label}下一页`} title="下一页" disabled={page >= document.numPages} onClick={() => goToPage(page + 1)} className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full border border-border bg-background/90 px-2 py-3 text-xl shadow disabled:opacity-30">›</button>
      </div>
    </>}
  </div>;
}
