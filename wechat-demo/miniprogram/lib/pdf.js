const documents=require('./documents');
const config=require('../config');const CACHE='paper-demo-pdf-cache-v1';
const call=(object,method,args)=>new Promise((resolve,reject)=>object[method]({...args,success:resolve,fail:reject}));
const owned=path=>typeof path==='string'&&path.startsWith(wx.env.USER_DATA_PATH+'/paperpdf-');
function entries(){return wx.getStorageSync(CACHE)||{};}
async function open(paper,kind,options={}){
 const cancelled=()=>{if(options.isCancelled&&options.isCancelled())throw Error('阅读已取消');};cancelled();
 const fs=wx.getFileSystemManager(),id=paper.id+'-'+kind,version=paper[kind==='pdf'?'pdf_sha256':'translation_sha256']||'v1';let cache=entries(),item=cache[id];
 if(item&&item.version===version&&owned(item.path)){try{await call(fs,'access',{path:item.path});}catch{item=null;}if(item){cancelled();await call(wx,'openDocument',{filePath:item.path,fileType:'pdf',enableMenu:true});cache[id].used=Date.now();wx.setStorageSync(CACHE,cache);return {cached:true};}}
 const result=await documents.download(paper,kind,options);
 cancelled();
 if(result.statusCode!==200)throw Error(result.statusCode===404?'该 PDF 尚未在服务端恢复':'PDF 下载失败（'+result.statusCode+'）');
 const header=await call(fs,'readFile',{filePath:result.tempFilePath,position:0,length:5});const signature=typeof header.data==='string'?header.data:String.fromCharCode(...new Uint8Array(header.data));if(signature!=='%PDF-')throw Error('下载内容不是有效 PDF，请检查来源');
 let filePath=result.tempFilePath,cached=false;
 try{const saved=await call(fs,'saveFile',{tempFilePath:result.tempFilePath,filePath:wx.env.USER_DATA_PATH+'/paperpdf-'+id+'-'+version.slice(0,12)+'.pdf'});filePath=saved.savedFilePath;cache=entries();cache[id]={path:filePath,version,used:Date.now()};const ordered=Object.keys(cache).sort((a,b)=>cache[b].used-cache[a].used);for(const old of ordered.slice(config.maxCachedPdfs)){if(owned(cache[old].path)){try{await call(fs,'unlink',{filePath:cache[old].path});}catch{continue;}}delete cache[old];}wx.setStorageSync(CACHE,cache);cached=true;}catch{ /* Temporary PDF can still be read when cache storage is full. */ }
 cancelled();await call(wx,'openDocument',{filePath,fileType:'pdf',enableMenu:true});return {cached};
}
async function clearCache(){const fs=wx.getFileSystemManager(),cache=entries();let failures=0;for(const key of Object.keys(cache)){if(owned(cache[key].path)){try{await call(fs,'unlink',{filePath:cache[key].path});}catch{failures++;continue;}}delete cache[key];}wx.setStorageSync(CACHE,cache);if(failures)throw Error('部分 PDF 缓存未能删除，请重试');}
module.exports={open,clearCache};
