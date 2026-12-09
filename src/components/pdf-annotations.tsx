"use client";
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { normalizeRect, type Annotation, type Rect } from '@/lib/annotations';
import { Button } from '@/components/ui/button';

export function PdfAnnotations({url,document,page,sheet,onPageChange}:{url:string;document:PDFDocumentProxy;page:number;sheet:HTMLDivElement|null;onPageChange:(page:number)=>void}) {
 const [items,setItems]=useState<Annotation[]>([]);
 const [selection,setSelection]=useState<{text:string;rects:Rect[];page:number}|null>(null);
 const [note,setNote]=useState('');const [editing,setEditing]=useState<string|null>(null);
 const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);const [ready,setReady]=useState(false);
 const [show,setShow]=useState(false);
 const path=url.split('?')[0];const kind=path.endsWith('/translation')?'translation':'pdf';
 const endpoint=`${path.replace(/\/(pdf|translation)$/,'')}/annotations?kind=${kind}&document=${document.fingerprints[0]}`;
 useEffect(()=>{let active=true;fetch(endpoint).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{if(active){setItems(data);setReady(true);}}).catch(()=>{if(active)setMessage('标注读取失败，请重新打开论文后重试。');});return()=>{active=false;};},[endpoint]);
 useEffect(()=>{
  function capture(){
   const selected=window.getSelection();
   if(!sheet || !selected || !selected.rangeCount || selected.isCollapsed)return;
   const range=selected.getRangeAt(0);const layer=sheet.querySelector('.pdf-text-layer');
   if(!layer?.contains(range.startContainer)||!layer.contains(range.endContainer))return;
   const bounds=sheet.getBoundingClientRect();
   const rects=Array.from(range.getClientRects()).filter(r=>r.width>1&&r.height>1).map(r=>normalizeRect(r,bounds)).filter(r=>r.x>=0&&r.y>=0&&r.x+r.w<=1.001&&r.y+r.h<=1.001);
   if(rects.length){setSelection({text:selected.toString().slice(0,20000),rects:rects.slice(0,500),page});setNote('');setEditing(null);}
  }
  sheet?.addEventListener('mouseup',capture);sheet?.addEventListener('keyup',capture);
  return()=>{sheet?.removeEventListener('mouseup',capture);sheet?.removeEventListener('keyup',capture);};
 },[sheet,page]);
 async function save(type:Annotation['type']){
  const current=items.find(a=>a.id===editing);
  if(!current&&!selection)return;
  const item:Annotation=current?{...current,note}:{id:crypto.randomUUID(),page:selection!.page,type,text:selection!.text,note,rects:selection!.rects};
  setBusy(true);try{const r=await fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)});if(!r.ok)throw Error();setItems(old=>[...old.filter(a=>a.id!==item.id),item]);setSelection(null);setEditing(null);setNote('');window.getSelection()?.removeAllRanges();setMessage('已保存到本地');}catch{setMessage('保存失败，标注尚未保存，请重试。');}finally{setBusy(false);}
 }
 async function remove(id:string){setBusy(true);try{const r=await fetch(`${endpoint}&annotation=${id}`,{method:'DELETE'});if(!r.ok)throw Error();setItems(old=>old.filter(a=>a.id!==id));if(editing===id){setEditing(null);setNote('');}setMessage('已删除');}catch{setMessage('删除失败，请重试。');}finally{setBusy(false);}}
 const active=items.find(a=>a.id===editing);
 return <div className="mb-3 rounded-lg border border-border bg-card p-3 text-sm" aria-label="PDF 标注工具">
  <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" onClick={()=>setShow(!show)}>标注列表（{items.length}）</Button><span className="text-muted-foreground">选中 PDF 文字后，可高亮、划线或添加批注。</span><span role="status">{message}</span></div>
  {(selection||active)&&<div className="mt-3 space-y-2"><p className="line-clamp-2 text-muted-foreground">{active?.text||selection?.text}</p><textarea aria-label="标注批注" placeholder="添加批注（可选）" maxLength={10000} value={note} onChange={e=>setNote(e.target.value)} className="w-full rounded border border-input bg-background p-2"/><div className="flex gap-2"><Button size="sm" disabled={busy||!ready} onClick={()=>void save('highlight')}>{active?'保存批注':'黄色高亮 / 保存批注'}</Button>{!active&&<Button size="sm" variant="outline" disabled={busy||!ready} onClick={()=>void save('underline')}>下划线</Button>}<Button size="sm" variant="outline" onClick={()=>{setSelection(null);setEditing(null);}}>取消</Button></div></div>}
  {show&&<div className="mt-3 max-h-60 space-y-2 overflow-auto">{!items.length&&<p>暂无标注。扫描版 PDF 需要先经过 OCR 才能选字。</p>}{[...items].sort((a,b)=>a.page-b.page).map(a=><div key={a.id} className="rounded border border-border p-2"><button className="text-left hover:underline" onClick={()=>{onPageChange(a.page);setEditing(a.id);setNote(a.note);setSelection(null);}}>第 {a.page} 页 · {a.type==='highlight'?'高亮':'下划线'} · {a.text}</button>{a.note&&<p className="mt-1 whitespace-pre-wrap">{a.note}</p>}<Button size="sm" variant="ghost" disabled={busy} onClick={()=>void remove(a.id)}>删除</Button></div>)}</div>}
  {sheet&&createPortal(<div className="pointer-events-none absolute inset-0 z-10" aria-label="当前页标注">{items.filter(a=>a.page===page).flatMap(a=>a.rects.map((r,i)=><button key={`${a.id}-${i}`} aria-label={`查看标注：${a.note||a.text}`} title={a.note||a.text} className="pointer-events-auto absolute cursor-pointer" style={{left:`${r.x*100}%`,top:`${r.y*100}%`,width:`${r.w*100}%`,height:`${r.h*100}%`,backgroundColor:a.type==='highlight'?'rgba(255,211,49,.3)':'transparent',borderBottom:a.type==='underline'?'2px solid #dc7131':undefined}} onClick={()=>{setEditing(a.id);setNote(a.note);setSelection(null);}}/>))}</div>,sheet)}
 </div>;
}
