"use client";
import {useEffect,useRef,useState} from 'react';
export function PaperNotes({paperId}:{paperId:string}){
 const section=useRef<HTMLElement>(null),fullscreenButton=useRef<HTMLButtonElement>(null);const [expanded,setExpanded]=useState(false);
 const iframe=useRef<HTMLIFrameElement>(null);const dirty=useRef(false);const [height,setHeight]=useState(420);
 const exit=()=>{if(document.fullscreenElement===section.current)void document.exitFullscreen().catch(()=>{});setExpanded(false);fullscreenButton.current?.focus({preventScroll:true});};
 async function toggleFullscreen(){if(expanded){exit();return;}setExpanded(true);try{await section.current?.requestFullscreen();}catch{/* Window-filling mode remains available when fullscreen is unsupported. */}}
 useEffect(()=>{
 if(!expanded)return;
 const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
 function key(event:KeyboardEvent){if(event.key==='Escape')exit();}
 function fullscreen(){if(!document.fullscreenElement)exit();}
 function message(event:MessageEvent){if(event.origin===location.origin&&event.source===iframe.current?.contentWindow&&event.data?.type==='paper-notes-exit-fullscreen')exit();}
 window.addEventListener('keydown',key);document.addEventListener('fullscreenchange',fullscreen);window.addEventListener('message',message);
 return()=>{document.body.style.overflow=overflow;window.removeEventListener('keydown',key);document.removeEventListener('fullscreenchange',fullscreen);window.removeEventListener('message',message);};
 },[expanded]);
 useEffect(()=>{
 function receive(event:MessageEvent){if(event.origin!==location.origin||event.source!==iframe.current?.contentWindow)return;
 if(event.data?.type==='paper-notes-dirty'){dirty.current=event.data.dirty===true;return;}
 if(event.data?.type!=='paper-notes-height')return;const value=event.data.height;if(typeof value==='number'&&Number.isFinite(value))setHeight(Math.min(50000,Math.max(300,value+4)));}
 function leave(event:BeforeUnloadEvent){if(dirty.current){event.preventDefault();event.returnValue='';}}
 function navigate(event:MouseEvent){const target=event.target as Element|null;const link=target?.closest('a');if(!dirty.current||!link||link.target==='_blank'||link.getAttribute('href')?.startsWith('#'))return;if(!window.confirm('笔记尚未保存完成。确定离开？建议取消并等待“已保存到本机”。')){event.preventDefault();event.stopPropagation();}}
 window.addEventListener('message',receive);window.addEventListener('beforeunload',leave);document.addEventListener('click',navigate,true);
 return()=>{window.removeEventListener('message',receive);window.removeEventListener('beforeunload',leave);document.removeEventListener('click',navigate,true)};
 },[]);
 return <section ref={section} className={expanded?"fixed inset-0 z-[100] flex h-dvh flex-col bg-background p-4 sm:p-6":"mt-8"} aria-label="我的阅读笔记"><div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3"><h2 className="font-serif text-xl">我的阅读笔记</h2><span className="text-xs text-muted-foreground">文字与照片保存在本机 · 与这篇论文关联</span><button ref={fullscreenButton} type="button" onClick={toggleFullscreen} aria-pressed={expanded} className="rounded-md border bg-background px-3 py-1.5 text-sm hover:bg-muted">{expanded?"退出全屏（Esc）":"全屏笔记"}</button></div><iframe allowFullScreen ref={iframe} key={paperId} title="论文图文块笔记" src={`/notes-editor.html?paper=${encodeURIComponent(paperId)}`} className="block w-full border-0" style={expanded?{flex:1,minHeight:0,height:"100%"}:{height}} /></section>;
}
