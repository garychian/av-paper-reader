import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validPages,verifyReport} from './reading';
const pages=[{page:4,text:'The average velocity field is estimated.'}];
const item={title:'平均速度',page:4,quote:'average velocity field',text:'模型估计平均速度。'};
test('matches whitespace but discards fabricated quotes and incorrect pages',()=>{
 const result=verifyReport(JSON.stringify({method:[item,{...item,page:1},{...item,quote:'invented evidence'}],formula:[{...item,quote:'average   velocity field'}]}),pages);
 assert.equal(result.method.length,1);assert.equal(result.formula.length,1);assert.deepEqual(result.experiment,[]);
});
test('blocks unsupported reports and ambiguous input',()=>{
 assert.throws(()=>verifyReport('{"method":[]}',pages));assert.equal(validPages(pages),true);
 assert.equal(validPages([...pages,...pages]),false);assert.equal(validPages([{page:1,text:'a'.repeat(6001)}]),false);
});
test('resolves a segment to the original page and text, ignoring invented IDs',()=>{
 const report=verifyReport(JSON.stringify({method:[{title:'解读',text:'解释',source:'4-1'},{title:'错误',text:'解释',source:'2-1'}]}),pages);
 assert.equal(report.method.length,1);assert.equal(report.method[0].quote,pages[0].text);assert.equal(report.method[0].page,4);
});
test('supports multiple source IDs without exposing unknown or duplicate citations',()=>{
 const result=verifyReport(JSON.stringify({method:[{title:'研究方法',text:'说明',source:'4-1, 4-1, 8-7, 5-1'}]}),[...pages,{page:5,text:'Additional evidence from the next page.'}]);
 assert.deepEqual(result.method[0].references?.map(r=>r.page),[4,5]);
});
