const {test}=require('node:test');const assert=require('node:assert/strict');
const config=require('../miniprogram/config');
const mapping=require('../miniprogram/data/cloud-files');
let init=0,requested=[],fail=false,progress=0;
global.wx={cloud:{init(o){assert.equal(o.env,'test-env');init++;},downloadFile(o){requested.push(o.fileID);queueMicrotask(()=>fail?o.fail({errMsg:'permission denied'}):o.success({tempFilePath:'/cloud.pdf'}));return {abort(){o.fail({errMsg:'abort'})},onProgressUpdate(fn){fn({progress:42})}}}},getAccountInfoSync:()=>({miniProgram:{envVersion:'develop'}}),downloadFile(o){queueMicrotask(()=>o.success({statusCode:200,tempFilePath:'/local.pdf'}));return {}}};
const docs=require('../miniprogram/lib/documents');
test('cloud requires configuration and correct environment, no HTTP fallback',async()=>{config.documentMode='cloud';await assert.rejects(docs.download({id:'p53'},'pdf'),/环境/);config.cloudEnvId='test-env';mapping.p53={pdf:'cloud://other.bucket/a.pdf'};await assert.rejects(docs.download({id:'p53'},'pdf'),/环境/);assert.equal(requested.length,0);});
test('cloud original and translation use separate fileIDs and expose progress',async()=>{mapping.p53={pdf:'cloud://test-env.bucket/a.pdf',translation:'cloud://test-env.bucket/b.pdf'};const r=await docs.download({id:'p53'},'pdf',{onProgress:p=>progress=p});assert.equal(r.statusCode,200);assert.equal(r.tempFilePath,'/cloud.pdf');await docs.download({id:'p53'},'translation');assert.equal(init,1);assert.deepEqual(requested,['cloud://test-env.bucket/a.pdf','cloud://test-env.bucket/b.pdf']);assert.equal(progress,42)});
test('cloud missing translation, permission and abort are explicit failures',async()=>{await assert.rejects(docs.download({id:'missing'},'translation'),/未导入/);fail=true;await assert.rejects(docs.download({id:'p53'},'pdf'),/permission denied/);fail=false;await assert.rejects(docs.download({id:'p53'},'pdf',{onTask:t=>t.abort()}),/abort/);await assert.rejects(docs.download({id:'p53'},'wrong'),/类型/)});
test('local development mode retains HTTP service',async()=>{config.documentMode='local';assert.equal((await docs.download({id:'p53'},'pdf')).tempFilePath,'/local.pdf');config.documentMode='typo';await assert.rejects(docs.download({id:'p53'},'pdf'),/模式/);config.documentMode='local'});
test('cloud document uses PDF validation and cache without touching local notes',async()=>{
 config.documentMode='cloud';const storage={'paper-demo-note-p53':{text:'keep'}},saved=new Set();let opened=0;
 wx.env={USER_DATA_PATH:'/user'};wx.getStorageSync=k=>storage[k];wx.setStorageSync=(k,v)=>storage[k]=v;
 wx.getFileSystemManager=()=>({access(o){saved.has(o.path)?o.success({}):o.fail({})},readFile(o){o.success({data:Uint8Array.from('%PDF-',c=>c.charCodeAt(0)).buffer})},saveFile(o){saved.add(o.filePath);o.success({savedFilePath:o.filePath})},unlink(o){saved.delete(o.filePath);o.success({})}});
 wx.openDocument=o=>{opened++;o.success({})};const pdf=require('../miniprogram/lib/pdf');const before=requested.length;
 await pdf.open({id:'p53'},'pdf');await pdf.open({id:'p53'},'pdf');await pdf.open({id:'p53'},'translation');
 assert.equal(requested.length-before,2);assert.equal(opened,3);assert.equal(saved.size,2);
 await pdf.clearCache();assert.equal(saved.size,0);assert.deepEqual(storage['paper-demo-note-p53'],{text:'keep'});config.documentMode='local';
});
