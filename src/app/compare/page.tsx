"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getPaper, papers } from "@/lib/papers";
import { compareRows, dimensions, guides, type Cell } from "@/lib/compare";
import type { Paper } from "@/lib/types";

const example = Object.keys(guides);
const name = (p:Paper) => guides[p.id]?.name || p.title.split(":")[0];
const url = (p:Paper,c:Cell) => c.url || "/papers/"+p.id+(c.page?"?pdfPage="+c.page+"#full-text":"");
const button = "rounded-lg border bg-card px-3 py-2 text-sm hover:bg-muted";

function useEvidence(p:Paper) {
  const [pages,setPages] = useState<string[]>([]);
  const [status,setStatus] = useState("正在查找本地 PDF…");
  useEffect(()=>{
    if (guides[p.id]) return;
    let stopped=false;
    let task: {destroy():Promise<void>} | undefined;
    async function read(){
      const path = "/api/papers/"+p.id+"/pdf";
      const response = await fetch(path+"/status");
      if (!response.ok) throw Error();
      if (!(await response.json()).available) {
        if (!stopped) setStatus("未导入 PDF · 仅用文库资料");
        return;
      }
      const pdf = await import("pdfjs-dist");
      if(stopped) return;
      pdf.GlobalWorkerOptions.workerSrc="/api/pdf-worker";
      const loading = pdf.getDocument(path);
      task=loading;
      const doc=await loading.promise;
      const text:string[]=[];
      for(let i=1;i<=Math.min(doc.numPages,30);i++){
        if(stopped) return;
        const content=await (await doc.getPage(i)).getTextContent();
        const line=content.items.map(t=>"str" in t?t.str:"").join(" ").replace(/-\s+(?=[a-z])/g,"").replace(/\s+/g," ");
        if (/^\s*(references|bibliography)\b/i.test(line)) break;
        text.push(line);
      }
      if(!stopped){
        setPages(text);
        setStatus(text.join("").trim()?"已检索 "+text.length+" / "+doc.numPages+" 页":"未提取到 PDF 文字");
      }
    }
    read().catch(()=>{if(!stopped)setStatus("PDF 读取失败 · 仅用文库资料")})
      .finally(()=>{const current=task; task=undefined; void current?.destroy()});
    return ()=>{stopped=true; void task?.destroy();task=undefined};
  },[p]);
  return {rows:compareRows(p,pages),status:guides[p.id]?"人工整理 · "+(guides[p.id].arxiv?"arXiv 原文":"本地原文"):status};
}

function Column({paper:p,remove}:{paper:Paper;remove:()=>void}){
  const {rows,status}=useEvidence(p);
  return <div className="row-span-7 grid grid-rows-subgrid border-l">
    <div className="bg-primary/5 p-4">
      <div className="flex justify-between gap-2">
        <Link href={"/papers/"+p.id} title={p.title} className="line-clamp-2 font-serif text-lg font-semibold text-primary hover:underline">{name(p)}</Link>
        <button className="self-start px-1 text-lg" aria-label={"移除 "+name(p)} onClick={remove}>×</button>
      </div>
      <p className="mt-2 text-xs">{p.venue.includes(String(p.year)) ? p.venue : [p.year,p.venue].filter(Boolean).join(" · ")}</p>
      <p className="mt-1 text-xs text-muted-foreground">{status}</p>
    </div>
    {rows.map((c,i)=><div className="border-t p-4 text-sm leading-6 wrap-anywhere" key={dimensions[i]}>
      {c?<>{c.text}<a className="mt-2 block text-xs text-primary hover:underline" href={url(p,c)} target="_blank" rel="noreferrer">
        {c.page?"原文第 "+c.page+" 页":c.source} ↗
      </a></>:<span className="text-muted-foreground">未提取到依据</span>}
    </div>)}
  </div>;
}

export default function Compare(){
  const [ids,setIds]=useState(example);
  const [query,setQuery]=useState("");
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    const param=new URLSearchParams(location.search).get("ids");
    if(param!==null)setIds([...new Set(param.split(",").filter(id=>getPaper(id)))].slice(0,4));
  },[]);
  function select(next:string[], keepOpen=false){
    setIds(next);
    history.replaceState(null,"","?ids="+next.join(","));
    setOpen(next.length<2 || (keepOpen && next.length<4));
    setQuery("");
  }
  const selected=ids.map(id=>getPaper(id)!);
  const results=papers.filter(p=>!ids.includes(p.id)&&[p.title,p.title_zh,p.authors,p.topic,guides[p.id]?.name].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const ordered=[...selected].sort((a,b)=>a.year-b.year);
  const links=selected.flatMap(p=>p.referenceImport?.citedBy.filter(ref=>ids.includes(ref.paperId)).map(ref=>name(getPaper(ref.paperId)!)+" 引用 "+name(p))??[]);
  return <div className="mx-auto max-w-[1440px] px-4 py-7 sm:px-8">
    <Link href="/" className="text-sm text-muted-foreground hover:underline">← 返回文库</Link>
    <div className="my-5 flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="font-serif text-3xl font-semibold">论文对比</h1>
        <p className="mt-2 text-sm text-muted-foreground">选择 2–4 篇 · 本地分析，不调用云端模型</p></div>
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={()=>select(example)}>示例对比</button>
        <button className={button} onClick={()=>select([])}>清空选择</button>
        <button className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={()=>setOpen(!open)}>{open?"收起":"选择论文"} · {ids.length}/4</button>
      </div>
    </div>
    {open&&<section className="mb-5 rounded-xl border bg-card p-4">
      <div className="mb-3 flex flex-wrap gap-2">{selected.map(p=><button className={button} key={p.id} onClick={()=>select(ids.filter(id=>id!==p.id),true)}>{name(p)} ×</button>)}</div>
      {ids.length===4?<p>已选满，点击上方论文名移除后再添加。</p>:<>
      <input autoFocus aria-label="搜索对比论文" className="w-full rounded-lg border p-3" placeholder="搜索标题、作者、主题或 UniAD 等简称" value={query} onChange={e=>setQuery(e.target.value)}/>
      <div className="mt-2 max-h-60 overflow-auto">{results.map(p=><button key={p.id} onClick={()=>select([...ids,p.id],true)} className="block w-full rounded-md p-2 text-left text-sm hover:bg-muted">＋ {guides[p.id]?.name==="UniAD"?"UniAD · ":""}{p.title} <span className="text-muted-foreground">{p.year}</span></button>)}
      {!results.length&&"未找到其他匹配论文"}</div></>}
    </section>}
    {ids.length>=2?<><section className="mb-4 rounded-xl border bg-card p-4">
      <h2 className="text-sm font-semibold">技术演进 · 按发表年份</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{ordered.map(p=><div className="border-l-2 border-primary/50 pl-3 text-sm" key={p.id}>
        <strong className="text-primary">{p.year} · {name(p)}</strong>
        <p className="mt-1 line-clamp-3">{guides[p.id]?.rows[4][0]||compareRows(p)[0]?.text||p.topic}</p>
      </div>)}</div>
      <p className="mt-3 text-xs text-muted-foreground">{links.length?"文库引用记录 · "+links.join("；"):"时间顺序不代表直接引用关系。"}</p>
    </section>
    <p className="mb-3 text-xs leading-5 text-muted-foreground">不同数据集和评测条件下的分数不宜直接排名。示例外的论文按关键词摘录摘要及本地 PDF 前 30 页，可能匹配到背景或相关工作，请点出处核对。</p>
    <div className="overflow-auto rounded-xl border bg-card">
      <div className="grid grid-flow-col grid-rows-[repeat(7,auto)]" style={{gridTemplateColumns:"104px repeat("+ids.length+", minmax(246px,1fr))"}}>
        {["对比维度",...dimensions].map(d=><div key={d} className="sticky left-0 z-10 border-b bg-muted px-3 py-4 text-sm font-medium">{d}</div>)}
        {selected.map(p=><Column key={p.id} paper={p} remove={()=>select(ids.filter(id=>id!==p.id),true)}/>)}
      </div>
    </div></>:<p>再选择 {2-ids.length} 篇即可生成对比表。</p>}
  </div>;
}
