const config = require('../config');
const files = require('../data/cloud-files');
let initializedEnv = '';

function init() {
  if (config.documentMode !== 'cloud') return;
  if (!config.cloudEnvId) throw Error('请先配置微信云开发环境');
  if (!wx.cloud || !wx.cloud.init) throw Error('当前微信版本不支持云开发，请更新微信');
  if (initializedEnv !== config.cloudEnvId) {
    wx.cloud.init({env: config.cloudEnvId, traceUser: false});
    initializedEnv = config.cloudEnvId;
  }
}

async function download(paper, kind, options = {}) {
  if (!['pdf', 'translation'].includes(kind)) throw Error('文档类型无效');
  let client, args;
  if (config.documentMode === 'cloud') {
    init();
    const fileID = files[paper.id] && files[paper.id][kind];
    if (!fileID) throw Error('这篇论文的' + (kind === 'pdf' ? '原文' : '中文全文') + '尚未导入云端');
    if (!fileID.startsWith('cloud://' + config.cloudEnvId + '.')) throw Error('论文文件与云环境不匹配');
    client = wx.cloud;
    args = {fileID};
  } else if (config.documentMode === 'local') {
    const base = config.documentBaseUrl.replace(/\/$/, '');
    const account = wx.getAccountInfoSync && wx.getAccountInfoSync();
    if (account && account.miniProgram.envVersion === 'release' && !base.startsWith('https://')) throw Error('正式版本需要配置 HTTPS 文档服务或云存储');
    const url = base ? base + '/api/papers/' + encodeURIComponent(paper.id) + '/' + kind : kind === 'pdf' && paper.pdf_url;
    if (!url) throw Error('中文全文服务尚未配置');
    client = wx;
    args = {url, timeout: 120000};
  } else throw Error('文档服务模式无效');
  return new Promise((resolve, reject) => {
    const task = client.downloadFile({...args,
      success: result => resolve({...result, statusCode: result.statusCode === undefined && config.documentMode === 'cloud' ? 200 : result.statusCode}),
      fail: error => reject(Error('文档下载失败：' + String(error.errMsg || error.message || '请检查网络和云存储权限')))
    });
    if (options.onTask) options.onTask(task);
    if (task && task.onProgressUpdate) task.onProgressUpdate(event => options.onProgress && options.onProgress(event.progress));
  });
}
module.exports = {init, download};
