"use client";
import {useEffect,useRef,useState} from 'react';
export function PaperNotes({paperId}:{paperId:string}){
 const iframe=useRef<HTMLIFrameElement>(null);const dirty=useRef(false);const [height,setHeight]=useState(420);
 useEffect(()=>{
 function receive(event:MessageEvent){if(event.origin!==location.origin||event.source!==iframe.current?.contentWindow)return;
 if(event.data?.type==='paper-notes-dirty'){dirty.current=event.data.dirty===true;return;}
 if(event.data?.type!=='paper-notes-height')return;const value=event.data.height;if(typeof value==='number'&&Number.isFinite(value))setHeight(Math.min(50000,Math.max(300,value+4)));}
 function leave(event:BeforeUnloadEvent){if(dirty.current){event.preventDefault();event.returnValue='';}}
 function navigate(event:MouseEvent){const target=event.target as Element|null;const link=target?.closest('a');if(!dirty.current||!link||link.target==='_blank'||link.getAttribute('href')?.startsWith('#'))return;if(!window.confirm('笔记尚未保存完成。确定离开？建议取消并等待“已保存到本机”。')){event.preventDefault();event.stopPropagation();}}
 window.addEventListener('message',receive);window.addEventListener('beforeunload',leave);document.addEventListener('click',navigate,true);
 return()=>{window.removeEventListener('message',receive);window.removeEventListener('beforeunload',leave);document.removeEventListener('click',navigate,true)};
 },[]);
 return <section className="mt-8" aria-label="我的阅读笔记"><div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-serif text-xl">我的阅读笔记</h2><span className="text-xs text-muted-foreground">文字与照片保存在本机 · 与这篇论文关联</span></div><iframe ref={iframe} key={paperId} title="论文图文块笔记" src={`/notes-editor.html?paper=${encodeURIComponent(paperId)}`} className="block w-full border-0" style={{height}} /></section>;
}
