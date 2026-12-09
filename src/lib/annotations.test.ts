import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRect, validAnnotation } from './annotations';
test('selection rectangles remain anchored through zoom', () => {
 assert.deepEqual(normalizeRect({left:150,top:240,width:100,height:20},{left:50,top:40,width:500,height:1000}),{x:0.2,y:0.2,w:0.2,h:0.02});
});
test('reject invalid geometry and malformed annotation data', () => {
 const a={id:'a',page:1,type:'highlight',text:'selected',note:'',rects:[{x:.1,y:.2,w:.3,h:.02}]};
 assert.equal(validAnnotation(a),true);
 assert.equal(validAnnotation({...a,page:0}),false);
 assert.equal(validAnnotation({...a,rects:[{x:NaN,y:0,w:1,h:1}]}),false);
 assert.equal(validAnnotation({...a,rects:[{x:.9,y:0,w:.5,h:.1}]}),false);
});
