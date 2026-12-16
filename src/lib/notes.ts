export type MindMapNode={id:string;parent:string|null;text:string;x:number;y:number;color:number;collapsed?:boolean;width?:number;height?:number};
export type MindMap={nodes:MindMapNode[]};
export type NoteBlock={id:string;type:'p'|'h2'|'bullet'|'todo'|'quote'|'image'|'mindmap';text:string;src?:string;checked?:boolean;mindmap?:MindMap};
export type Note={title:string;blocks:NoteBlock[]};
const safeId=(id:unknown):id is string=>typeof id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(id);
export function validMindMap(value:unknown):value is MindMap{
 if(!value||typeof value!=='object')return false;const nodes=(value as MindMap).nodes;
 if(!Array.isArray(nodes)||nodes.length<1||nodes.length>1000)return false;
 if(!nodes.every(n=>n&&safeId(n.id)&&(n.parent===null||safeId(n.parent))&&typeof n.text==='string'&&n.text.length<=120&&Number.isFinite(n.x)&&Math.abs(n.x)<=1000000&&Number.isFinite(n.y)&&Math.abs(n.y)<=1000000&&Number.isInteger(n.color)&&n.color>=0&&n.color<=3&&(n.collapsed===undefined||typeof n.collapsed==='boolean')&&(n.width===undefined||(Number.isFinite(n.width)&&n.width>=140&&n.width<=900))&&(n.height===undefined||(Number.isFinite(n.height)&&n.height>=60&&n.height<=700))))return false;
 const lookup=new Map(nodes.map(n=>[n.id,n]));if(lookup.size!==nodes.length||nodes.filter(n=>n.parent===null).length!==1)return false;
 for(const node of nodes){const seen=new Set<string>();let current:MindMapNode|undefined=node;while(current){if(seen.has(current.id))return false;seen.add(current.id);if(current.parent===null)break;current=lookup.get(current.parent);if(!current)return false;}}
 return true;
}
export function validNote(value:unknown):value is Note {
 if(!value||typeof value!=='object')return false;const n=value as Note;
 return typeof n.title==='string'&&n.title.length<=300&&Array.isArray(n.blocks)&&n.blocks.length<=1000&&new Set(n.blocks.map(b=>b?.id)).size===n.blocks.length&&n.blocks.every(b=>b&&safeId(b.id)&&['p','h2','bullet','todo','quote','image','mindmap'].includes(b.type)&&typeof b.text==='string'&&b.text.length<=100000&&(b.checked===undefined||typeof b.checked==='boolean')&&(b.type!=='mindmap'||validMindMap(b.mindmap))&&(b.type!=='image'||(typeof b.src==='string'&&b.src.length<=4200000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(b.src))));
}
