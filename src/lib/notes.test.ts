import {test} from 'node:test';import assert from 'node:assert/strict';
import {validNote} from './notes';
test('validates block notes and rejects executable image sources',()=>{
 const note={title:'笔记',blocks:[{id:'test',type:'p',text:'我的理解'}]};assert.equal(validNote(note),true);
 assert.equal(validNote({...note,blocks:[{id:'x',type:'image',text:'',src:'javascript:alert(1)'}]}),false);
 assert.equal(validNote({...note,blocks:[{id:'x',type:'unknown',text:''}]}),false);
 assert.equal(validNote({...note,blocks:[note.blocks[0],note.blocks[0]]}),false);
});
test('mindmap blocks accept a tree and reject cycles, orphans and invalid coordinates',()=>{
 const root={id:'root',parent:null,text:'中心主题',x:180,y:200,color:0};const child={id:'a',parent:'root',text:'方法',x:480,y:200,color:1};
 const note=(nodes:unknown[])=>({title:'论文',blocks:[{id:'map',type:'mindmap',text:'脑图',mindmap:{nodes}}]});
 assert.equal(validNote(note([root,child])),true);
 assert.equal(validNote(note([{...root,collapsed:true},child])),true);
 assert.equal(validNote(note([{...root,collapsed:false},child])),true);
 assert.equal(validNote(note([{...root,width:480,height:180},child])),true);
 for(const dimensions of [{width:139},{width:901},{width:NaN},{height:59},{height:701},{height:'100'}])assert.equal(validNote(note([{...root,...dimensions},child])),false);
 assert.equal(validNote(note([{...root,collapsed:'yes'},child])),false);
 assert.equal(validNote(note([root,{...child,parent:'missing'}])),false);
 assert.equal(validNote(note([root,{...child,parent:'a'}])),false);
 assert.equal(validNote(note([root,child,{...child}])),false);
 assert.equal(validNote(note([root,{...child,x:Infinity}])),false);
 assert.equal(validNote(note([root,{...child,color:99}])),false);
 assert.equal(validNote(note([root,{...child,parent:null}])),false);
});

test('large mindmaps can grow past 250 nodes and reject more than 1000',()=>{const note=(count:number)=>({title:'容量',blocks:[{id:'map',type:'mindmap',text:'',mindmap:{nodes:Array.from({length:count},(_,i)=>({id:'n'+i,parent:i?'n0':null,text:'节点'+i,x:i*290,y:i*85,color:0}))}}]});assert.equal(validNote(note(251)),true);assert.equal(validNote(note(1000)),true);assert.equal(validNote(note(1001)),false);});
