export type SourcePage={page:number;text:string};
export type ReadingItem={title:string;text:string;page:number;quote:string;references?:SourcePage[];math?:string};
export type Report={method:ReadingItem[];formula:ReadingItem[];experiment:ReadingItem[]};
export const categories=["method","formula","experiment"] as const;
export function validPages(value:unknown):value is SourcePage[]{
 return Array.isArray(value)&&value.length>0&&value.length<=80&&value.every((p,i)=>p&&Number.isInteger(p.page)&&p.page>0&&p.page<=5000&&(!i||p.page>value[i-1].page)&&typeof p.text==="string"&&p.text.length<=6000)&&value.reduce((n,p)=>n+p.text.length,0)<=48000;
}
export function evidence(pages:SourcePage[]){
 return pages.flatMap(p=>Array.from(p.text.matchAll(/.{1,180}(?:\s|$)|.{1,180}/gu),(m,i)=>({id:p.page+"-"+(i+1),page:p.page,text:m[0].trim()})));
}
export function verifyReport(raw:string,pages:SourcePage[]):Report{
 const obj=JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?/i,"").replace(/\x60{3}$/,""));
 const sources=new Map(evidence(pages).map(row=>[row.id,row]));
 const report:Report={method:[],formula:[],experiment:[]};
 const compact=(s:string)=>s.replace(/\s/g,"");
 for(const key of categories){
  if(!Array.isArray(obj?.[key]))continue;
  for(const entry of obj[key].slice(0,5)){
   const ids=String(entry?.source??"").split(/[,，;、]/).map(id=>id.trim());
   const references=Array.from(new Set(ids)).map(id=>sources.get(id)).filter(row=>row!==undefined).filter(row=>row.text.length>=8).slice(0,4);
   const source=references[0];
   const item=source?{...entry,page:source.page,quote:source.text}:entry;
   const page=pages.find(p=>p.page===item?.page);
   if(!page||typeof item.title!=="string"||!item.title.trim()||typeof item.text!=="string"||!item.text.trim()||typeof item.quote!=="string")continue;
   const q=compact(item.quote);
   if(q.length<8||q.length>250||!compact(page.text).includes(q))continue;
   report[key].push({title:item.title.slice(0,90),text:item.text.slice(0,1800),page:page.page,references,quote:item.quote.slice(0,350),math:typeof item.math==="string"?item.math.slice(0,450):undefined});
  }
 }
 if(!categories.some(k=>report[k].length))throw Error("no verified citations");
 return report;
}
