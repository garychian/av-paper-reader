import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {GET,PUT} from '../app/api/papers/[id]/notes/route';
test('notes persist images, isolate papers and reject stale writes',async()=>{const dir=await mkdtemp(join(tmpdir(),'paper-notes-'));const prior=process.env.APP_DATA_DIR;process.env.APP_DATA_DIR=dir;const context={params:Promise.resolve({id:'p26'})};const url='http://localhost/api/papers/p26/notes';const request=(body:unknown,origin?:string)=>new Request(url,{method:'PUT',headers:origin?{origin}:{},body:JSON.stringify(body)});const image='data:image/png;base64,iVBORw0KGgo=';const note={revision:0,title:'我的理解',blocks:[{id:'a',type:'p',text:'文字'},{id:'b',type:'image',text:'配图',src:image},{id:'map',type:'mindmap',text:'结构',mindmap:{nodes:[{id:'root',parent:null,text:'研究问题',x:180,y:200,color:0,collapsed:true,width:480,height:180},{id:'child',parent:'root',text:'折叠后仍保存的子节点',x:480,y:200,color:1}]}}]};try{
 assert.equal((await GET(new Request(url),context)).status,200);
 assert.equal((await PUT(request(note,'http://evil.test'),context)).status,403);
 assert.equal((await PUT(request(note),context)).status,200);
 const loaded=await(await GET(new Request(url),context)).json();assert.equal(loaded.blocks[1].src,image);assert.equal(loaded.title,'我的理解');assert.deepEqual(loaded.blocks[2],note.blocks[2]);assert.equal(loaded.revision,1);
 assert.equal((await PUT(request({...note,title:'stale'}),context)).status,409);
 const other=await(await GET(new Request(url),{params:Promise.resolve({id:'p1'})})).json();assert.equal(other.revision,0);
 assert.equal((await PUT(request({...note,revision:1,title:'updated'}),context)).status,200);
 }finally{if(prior===undefined)delete process.env.APP_DATA_DIR;else process.env.APP_DATA_DIR=prior;await rm(dir,{recursive:true,force:true});}});
