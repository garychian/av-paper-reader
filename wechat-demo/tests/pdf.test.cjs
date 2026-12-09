const {test}=require('node:test');const assert=require('node:assert/strict');
let bytes='%PDF-',downloads=0,opens=0,fail=false;const store={},files=new Set();
global.wx={env:{USER_DATA_PATH:'/user'},getStorageSync:k=>store[k],setStorageSync:(k,v)=>store[k]=v,removeStorageSync:k=>delete store[k],getAccountInfoSync:()=>({miniProgram:{envVersion:'develop'}}),
 getFileSystemManager:()=>({access({path,success,fail}){files.has(path)?success({}):fail({})},readFile({success}){success({data:Uint8Array.from(bytes,c=>c.charCodeAt(0)).buffer})},saveFile({tempFilePath,filePath,success}){const savedFilePath=filePath;files.add(savedFilePath);success({savedFilePath})},unlink({filePath,success}){files.delete(filePath);success&&success({})}}),
 downloadFile(options){downloads++;queueMicrotask(()=>options.success({statusCode:fail?404:200,tempFilePath:'download-'+downloads}));return {onProgressUpdate(){},abort(){options.fail({errMsg:'abort'})}}},openDocument({filePath,fileType,enableMenu,success}){assert.equal(fileType,'pdf');assert.equal(enableMenu,true);assert.ok(filePath);opens++;success({})}};
const pdf=require('../miniprogram/lib/pdf');const paper={id:'p26',pdf_url:'https://arxiv.org/pdf/2602.20060'};
test('open/cache/reopen original and isolate Chinese document',async()=>{await pdf.open(paper,'pdf');assert.equal(downloads,1);await pdf.open(paper,'pdf');assert.equal(downloads,1);await pdf.open(paper,'translation');assert.equal(downloads,2);assert.equal(opens,3)});
test('bad HTTP and non-PDF files are not opened',async()=>{fail=true;await assert.rejects(pdf.open({...paper,id:'p53'},'pdf'));fail=false;bytes='<html';const before=opens;await assert.rejects(pdf.open({...paper,id:'p1'},'pdf'));assert.equal(opens,before);bytes='%PDF-'});
test('cache clearing leaves notes untouched',async()=>{store['paper-demo-note-p26']={text:'keep'};await pdf.clearCache();assert.deepEqual(store['paper-demo-note-p26'],{text:'keep'});assert.equal(files.size,0)});

test('cancelled reader does not open a document',async()=>{const before=opens;await assert.rejects(pdf.open(paper,'pdf',{isCancelled:()=>true}));assert.equal(opens,before)});
