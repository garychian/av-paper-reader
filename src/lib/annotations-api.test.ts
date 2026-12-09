import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {GET,PUT,DELETE} from '../app/api/papers/[id]/annotations/route';
test('durable annotations are isolated by PDF identity; mutations validate origin', async()=>{
 const dir=await mkdtemp(join(tmpdir(),'annotations-api-'));const previous=process.env.APP_DATA_DIR;process.env.APP_DATA_DIR=dir;
 const endpoint='http://localhost/api/papers/p1/annotations?kind=pdf&document=0123456789abcdef';const context={params:Promise.resolve({id:'p1'})};
 const sameOrigin=new Request('http://localhost:43124/api/test',{headers:{origin:'http://127.0.0.1:43124',host:'127.0.0.1:43124'}});
 const {safeMutation}=await import('./local-documents');
 assert.equal(safeMutation(sameOrigin),true);
 const item={id:'test-note',page:1,type:'highlight',text:'hello',note:'persistent note',rects:[{x:.1,y:.2,w:.3,h:.02}]};
 try{
 assert.equal((await PUT(new Request(endpoint,{method:'PUT',headers:{origin:'http://evil.example'},body:JSON.stringify(item)}),context)).status,403);
 assert.equal((await PUT(new Request(endpoint,{method:'PUT',body:JSON.stringify({...item,page:-1})}),context)).status,400);
 assert.equal((await PUT(new Request(endpoint,{method:'PUT',body:JSON.stringify(item)}),context)).status,200);
 assert.deepEqual(await (await GET(new Request(endpoint),context)).json(),[item]);
 assert.deepEqual(await (await GET(new Request(endpoint.replace('0123456789abcdef','fedcba9876543210')),context)).json(),[]);
 assert.deepEqual(await (await GET(new Request(endpoint.replace('kind=pdf','kind=translation')),context)).json(),[]);
 const edited={...item,note:'edited'};await PUT(new Request(endpoint,{method:'PUT',body:JSON.stringify(edited)}),context);
 assert.deepEqual(await (await GET(new Request(endpoint),context)).json(),[edited]);
 await DELETE(new Request(endpoint+'&annotation=test-note',{method:'DELETE'}),context);
 assert.deepEqual(await (await GET(new Request(endpoint),context)).json(),[]);
 }finally{if(previous===undefined)delete process.env.APP_DATA_DIR;else process.env.APP_DATA_DIR=previous;await rm(dir,{recursive:true,force:true});}
});
