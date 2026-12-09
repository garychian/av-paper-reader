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
 assert.equal(validNote(note([root,{...child,parent:'missing'}])),false);
 assert.equal(validNote(note([root,{...child,parent:'a'}])),false);
 assert.equal(validNote(note([root,child,{...child}])),false);
 assert.equal(validNote(note([root,{...child,x:Infinity}])),false);
 assert.equal(validNote(note([root,{...child,color:99}])),false);
 assert.equal(validNote(note([root,{...child,parent:null}])),false);
});
