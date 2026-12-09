import {mkdir,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';import {randomUUID} from 'node:crypto';
import {existsPaper,safeMutation,error} from '@/lib/local-documents';import {validNote} from '@/lib/notes';
async function folder(params:Promise<{id:string}>){const {id}=await params;if(!existsPaper(id))return null;return join(process.env.APP_DATA_DIR||join(process.cwd(),'data','local-documents'),id);}
async function read(dir:string){try{return JSON.parse(await readFile(join(dir,'notes.json'),'utf8'));}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {title:'',blocks:[],revision:0};throw e;}}
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){const dir=await folder(params);if(!dir)return error('论文不存在',404);try{return Response.json(await read(dir),{headers:{'Cache-Control':'no-store'}});}catch{return error('笔记读取失败',500);}}
export async function PUT(request:Request,{params}:{params:Promise<{id:string}>}){
 if(!safeMutation(request))return error('请求来源不被允许',403);
 const dir=await folder(params);if(!dir)return error('论文不存在',404);
 if(Number(request.headers.get('content-length'))>20*1024*1024)return error('笔记图片总大小超过 20MB',413);
 const text=await request.text();if(text.length>20*1024*1024)return error('笔记图片总大小超过 20MB',413);
 let note;try{note=JSON.parse(text);}catch{return error('笔记格式无效');}
 const revision=note.revision;
 if(!validNote(note)||!Number.isSafeInteger(revision)||revision<0)return error('笔记格式或图片无效');
 await mkdir(dir,{recursive:true});const lock=join(dir,'.notes-lock');
 try{await mkdir(lock);}catch{return error('笔记正在保存，请重试',409);}
 const temp=join(dir,`.notes-${randomUUID()}.tmp`);
 try{const old=await read(dir);if(old.revision!==revision)return error('另一窗口已修改笔记，请先复制当前内容，再重新打开论文',409);
 const saved={title:note.title,blocks:note.blocks,revision:old.revision+1,updatedAt:new Date().toISOString()};
 await writeFile(temp,JSON.stringify(saved),{mode:0o600});await rename(temp,join(dir,'notes.json'));return Response.json({revision:saved.revision,updatedAt:saved.updatedAt});
 }finally{await rm(temp,{force:true});await rm(lock,{recursive:true,force:true});}
}
