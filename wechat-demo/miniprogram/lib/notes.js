const key=id=>'paper-demo-note-'+id;
function load(id){return wx.getStorageSync(key(id))||{title:'',text:'',images:[],updatedAt:''};}
function save(id,note){const value={...note,updatedAt:new Date().toISOString()};wx.setStorageSync(key(id),value);return value;}
module.exports={load,save};
