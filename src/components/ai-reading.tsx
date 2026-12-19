"use client";
import {useEffect,useRef,useState} from "react";
import type {PDFDocumentProxy} from "pdfjs-dist";
import {categories,type Report,type SourcePage} from "@/lib/reading";
import katex from "katex";
type Result={report:Report;model:string;scope:string};
export function AIReading({pdf,id,page,jump,excerpt}:{pdf:PDFDocumentProxy;id:string;page:number;jump:(n:number)=>void;excerpt:(s:string)=>void}){
 const key="reading-v1:"+id+":"+pdf.fingerprints[0];
 const [result,setResult]=useState<Result|null>(null),[status,setStatus]=useState(""),[running,setRunning]=useState(false),[tab,setTab]=useState(0);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>{
  try{const saved=localStorage.getItem(key);if(saved){const r=JSON.parse(saved);setResult(r);setTab(Math.max(0,categories.findIndex(k=>r.report[k].length)));}}catch{/* Storage may be disabled. */}
  return ()=>active.current?.abort();
 },[key]);
 async function generate(single:boolean){
  if(active.current)return;
  const controller=new AbortController();active.current=controller;setRunning(true);
  try{
   const pages:SourcePage[]=[];let remaining=48000,partial=false;
   for(let i=single?page:1;i<=(single?page:pdf.numPages);i++){
    if(!remaining||pages.length===80){partial=true;break;}
    setStatus("正在提取第 "+i+" 页…");
    const content=await (await pdf.getPage(i)).getTextContent();
    if(controller.signal.aborted)return;
    const text=content.items.map(x=>"str" in x?x.str:"").join(" ").replace(/\s+/g," ").trim();
    if(text.length<10){partial=true;continue;}
    const part=text.slice(0,Math.min(remaining,6000));
    if(part.length<text.length)partial=true;
    pages.push({page:i,text:part});remaining-=part.length;
   }
   if(!pages.length)throw Error("没有可提取的文字，扫描版请先做 OCR。");
   setStatus("正在分析 "+pages.length+" 页文字并核对引文…");
   const response=await fetch('/api/papers/'+encodeURIComponent(id)+'/reading',{method:"POST",headers:{"Content-Type":"application/json","X-Paper-Reading":"1"},body:JSON.stringify(pages),signal:controller.signal});
   const payload=await response.json();
   if(!response.ok)throw Error(payload.error||"生成失败，请重试");
   const r:Result={...payload,scope:(single?"第 "+page+" 页":"已分析 "+pages.length+" / "+pdf.numPages+" 页")+(partial?" · 仅部分文字":"")};
   setResult(r);setTab(categories.findIndex(k=>r.report[k].length));setStatus("");
   try{localStorage.setItem(key,JSON.stringify(r));}catch{setStatus("报告已生成，当前浏览器无法缓存。");}
  }catch(e){setStatus(controller.signal.aborted?"已取消":e instanceof Error?e.message:"生成失败，请重试");}
  finally{active.current=null;setRunning(false);}
 }
 return <div className="space-y-3 py-3 text-sm">
 <p className="text-xs leading-5 text-muted-foreground">点击生成会将所选范围的 PDF 文字发送至智谱。只在本机缓存最近一次报告，重新生成会替换它。</p>
 <div className="flex flex-wrap gap-2">{running?<button className="rounded-md border px-3 py-2" onClick={()=>active.current?.abort()}>取消生成</button>:<>
 <button className="rounded-md bg-primary px-3 py-2 text-primary-foreground" onClick={()=>generate(false)}>{result?"重新精读论文":"生成论文精读"}</button>
 <button className="rounded-md border px-3 py-2" onClick={()=>generate(true)}>解读第 {page} 页</button></>}</div>
 <p role="status">{status}</p>
 {result&&<><small className="text-muted-foreground">{result.model} · {result.scope} · 请核对原文</small>
 <div className="flex gap-3 border-b">{categories.map((k,i)=><button key={k} className="border-b-2 border-transparent py-2 aria-pressed:border-primary" aria-pressed={tab===i} onClick={()=>setTab(i)}>{["方法精读","公式","实验解读"][i]}</button>)}</div>
 {!result.report[categories[tab]].length&&<p>此部分暂无可核对的解读。可翻到对应页单独生成。</p>}
 {result.report[categories[tab]].map((item,i)=><div key={i} className="space-y-3 border-b pb-4"><h3 className="text-base font-semibold">{item.title}</h3>
 {item.math&&<div className="overflow-auto rounded-lg bg-muted px-2" dangerouslySetInnerHTML={{__html:katex.renderToString(item.math,{displayMode:true,throwOnError:false,trust:false,maxExpand:300,maxSize:10})}}/>}
 <p className="leading-7">{item.text}</p><details><summary className="cursor-pointer text-xs text-muted-foreground">核对原文 · {item.references?.length||1} 处</summary>
 {(item.references?.length?item.references:[{page:item.page,text:item.quote}]).map((ref,j)=><blockquote key={j} className="my-2 border-l-2 pl-3 text-xs leading-5 text-muted-foreground"><button className="mr-2 underline" onClick={()=>jump(ref.page)}>第 {ref.page} 页</button>{ref.text}</blockquote>)}</details>
 <div className="flex justify-between"><button className="rounded bg-muted px-2 py-1" onClick={()=>jump(item.page)}>原文第 {item.page} 页 ↖</button>
 <button onClick={()=>excerpt(["AI 精读 · "+item.title+"（原文第 "+item.page+" 页）",item.math?"$$"+item.math+"$$":"",item.text,"原文："+item.quote].filter(Boolean).join("\n"))}>＋ 摘到笔记</button></div></div>)}</>}
 </div>;
}
