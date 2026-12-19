"use client";
import {AIReading} from "./ai-reading";
import type {PDFDocumentProxy} from "pdfjs-dist";
import {useState} from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

export type Passage = {page:number; label:string; box:number[]};
const sections = [
 {title:"方法精读", heading:"如何一步生成多条候选轨迹？", items:[
 {title:"从场景到规划",text:"图像和自车状态提供场景信息。模型并行生成多条候选轨迹，再结合场景重构最终轨迹。",page:5,label:"图 3",box:[9,9,82,36]},
 {title:"候选从哪里来？",text:"把专家轨迹归一化并聚类，以多个高斯分量表示不同驾驶风格。模型从连续分布中采样，减少对固定轨迹词表的依赖。",page:5,label:"§ 4.2",box:[8,46,41,44]},
 {title:"一步如何完成？",text:"网络根据场景估计从噪声到目标轨迹的平均速度。一次更新得到一个候选，多条候选可并行计算。",page:5,label:"§ 4.3",box:[51,68,41,23]},
 {title:"候选都不理想怎么办？",text:"自适应重构模块 ARM 通过注意力融合候选和场景特征，可以输出一条不同于所有候选的新轨迹。",page:3,label:"引言",box:[8,9,41,18]}]},
 {title:"公式",heading:"平均速度为什么能用一步？",items:[
 {title:"用区间平均描述变化",math:String.raw`u(z_t,r,t)=\frac{1}{t-r}\int_r^t v(z_\tau,\tau)\,d\tau`,text:"把瞬时速度 v 沿生成路径积分，再除以区间长度 t − r。这里的速度是样本在轨迹空间里的变化率，r 和 t 表示生成时间，与汽车的实际行驶时间不同。",page:4,label:"公式 2",box:[9,82,40,6]},
 {title:"训练时如何得到目标？",math:String.raw`u=v-(t-r)\frac{d u}{dt}`,text:"对区间位移求导，得到平均速度与瞬时速度的关系。这里的全导数同时考虑样本位置和时间的变化。",page:4,label:"公式 3–4",box:[51,9,41,12]},
 {title:"推理只需要一次更新",math:String.raw`x_1=x_0+1\cdot u_\theta(x_0,0,1)`,text:"区间从 0 到 1，长度为 1。网络直接预测平均速度，加到起始样本上得到候选轨迹。省去逐步积分后，模型本身仍有预测误差。",page:4,label:"公式 5",box:[51,28,41,7]}]},
 {title:"实验解读",heading:"论文的结果能说明什么？",items:[
 {title:"作者报告的结果",text:"NAVSIM v1 的 PDMS 为 89.0，NAVSIM v2 的 EPDMS 为 89.5。两个版本采用不同指标，分数之差不能当作性能提升。",page:3,label:"引言 · 实验结果",box:[8,28,40,14]}]}
];
export function CloseReading({pdf,page,jump,paperId,curated,locate,viewNotes}:{pdf:PDFDocumentProxy|null;page:number;jump:(n:number)=>void;paperId:string;curated:boolean;locate:(p:Passage)=>void;viewNotes:()=>void}){
 const [tab,setTab]=useState(0),[notice,setNotice]=useState("");
 const [sample,setSample]=useState(false);
 const section=sections[tab];
 function excerpt(text:string){
   const frame=document.querySelector<HTMLIFrameElement>('iframe[title="论文图文块笔记"]');
   if(!frame?.contentWindow){setNotice("笔记尚未就绪，请稍后重试");return;}
   const channel=new MessageChannel();
   setNotice("正在添加…");
   const timeout=setTimeout(()=>{channel.port1.close();setNotice("未收到确认，请查看笔记后再试");},3500);
   channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();setNotice(e.data);};
   frame.contentWindow.postMessage({type:"reading-excerpt",paperId,text},location.origin,[channel.port2]);
 }
 return <aside className="flex min-h-0 min-w-0 flex-col rounded-2xl border bg-card p-5 md:max-h-[94vh]">
 <div className="flex flex-wrap items-center justify-between gap-2"><strong>论文精读</strong><button className="text-sm underline" onClick={viewNotes}>查看笔记 ↗</button></div>
 {curated&&<button className="my-2 self-start text-xs underline" onClick={()=>setSample(!sample)}>{sample?"返回实时 AI 精读":"查看 MeanFuser 预写示例"}</button>}
 {!sample&&<div className="min-h-0 overflow-auto">{pdf?<AIReading key={paperId+pdf.fingerprints[0]} pdf={pdf} id={paperId} page={page} jump={jump} excerpt={excerpt}/>:<p>正在读取 PDF…</p>}</div>}
 {sample&&curated&&<>
 {curated&&<div className="flex gap-3 border-b">{sections.map((s,i)=><button key={s.title} aria-pressed={i===tab} className="border-b-2 border-transparent py-2 text-sm aria-pressed:border-primary aria-pressed:font-semibold" onClick={()=>{setTab(i);locate(s.items[0]);}}>{s.title}</button>)}</div>}
 <div className="overflow-auto" key={tab}>
 {curated&&<><h2 className="mt-5 font-serif text-2xl">{section.heading}</h2>
 {section.items.map(item=><div key={item.title} className="border-b py-4"><h3 className="font-semibold">{item.title}</h3>
 {"math" in item&&<div className="my-3 overflow-x-auto rounded-lg bg-muted px-2" dangerouslySetInnerHTML={{__html:katex.renderToString(item.math,{displayMode:true,throwOnError:false})}}/>}
 <p className="my-2 text-sm leading-7">{item.text}</p>
 <div className="flex flex-wrap justify-between gap-2 text-sm"><button className="rounded-md bg-muted px-2 py-1" onClick={()=>locate({...item})}>第 {item.page} 页 · {item.label} ↖</button>
 <button onClick={()=>excerpt(['MeanFuser · '+item.title+'（原文第 '+item.page+' 页 · '+item.label+'）',"math" in item?'$$'+item.math+'$$':'',item.text].filter(Boolean).join('\n'))}>＋ 摘到笔记</button></div></div>)}
 {tab===2&&<div className="my-4 rounded-lg bg-muted p-4 text-sm leading-7"><b>延伸思考 · 断头路泊车</b><p>这些成绩无法直接证明狭窄路段的掉头能力。可另测路沿最小间距、换挡次数、掉头成功率和泊入误差。</p></div>}</>}
 </div></>}
 <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><button className="rounded-lg border px-3 py-2" onMouseDown={e=>e.preventDefault()} onClick={()=>{
 const s=window.getSelection(),layer=document.querySelector("#full-text .pdf-text-layer");
 if(!s?.toString().trim()||!layer?.contains(s.anchorNode)||!layer.contains(s.focusNode)){setNotice("请先选中原文文字");return;}
 const page=layer.parentElement?.querySelector("canvas")?.getAttribute("aria-label");
 excerpt(page+"\n"+s.toString().trim());
 }}>摘录原文选段</button><span role="status">{notice}</span></div></aside>
}
