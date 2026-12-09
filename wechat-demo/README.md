# 论文手记 · 微信小程序本地开发版

本项目包含92篇精选论文、搜索与主题筛选、中英文摘要、图文笔记，以及原文PDF/中文全文阅读。没有修改现有Mac应用和私人笔记。

## 启动预览

在本目录执行 `python3 server.py`，打开 http://127.0.0.1:43132/preview/ 。服务默认仅监听本机，PDF从上级项目的recovery/local-documents读取并对照manifest.json校验。服务只提供白名单论文和预览资源，不提供私人笔记目录。

## 微信开发者工具

导入本目录（project.config.json所在目录）。当前已配置 AppID wx1aa48b79bd136349，微信开发者工具已登录并开启本机命令行服务；开发者工具网络已按用户授权设为直连。尚未上传或发布。

miniprogram/config.js中的documentBaseUrl目前是http://127.0.0.1:43132，适用于同一台Mac的模拟器，项目临时关闭合法域名校验。手机上的127.0.0.1不指向这台Mac。真机正常预览需部署可访问的HTTPS文档服务、配置downloadFile合法域名，并替换documentBaseUrl；发布前恢复域名校验。server.py仅供本地验证，不是生产后端，不能直接用于公开部署。

## 已实现

- 92篇论文的搜索、主题筛选和中英文摘要。
- 原文和中文PDF下载、进度、错误提示及文件头校验，通过wx.openDocument打开。
- 最近4份PDF本机缓存，原文/译文分别保存；缓存不足仍尝试打开临时文件。清缓存不会删除笔记。
- 图文笔记、相册/拍照、本机保存和重新打开；原生端最多9张图片、单张5MB。
- 离开页面时取消下载，清除PDF缓存前确认。

## 检查与限制

`node --test tests/pdf.test.cjs` 覆盖文档缓存、原文/译文隔离、错误PDF拒绝、取消和清缓存保护笔记。已对UniOcc两份真实PDF验证完整下载、SHA-256、范围请求与错误路径。浏览器预览的搜索、摘要、笔记保存和两个真实PDF入口已检查。

2026-12-08 已在微信开发者工具 Stable 1.06.2503300、基础库3.18.1 中验证原生首页显示92篇论文、搜索UniOcc只返回1篇，以及详情页中文摘要和原文/译文阅读入口。已修复原生运行时不支持直接require JSON引起的空白页，原生页面改用data/papers.js模块。PDF阅读、图片选择和笔记持久化的真机测试仍待完成；现有API模拟和浏览器检查不能替代真机验证。

此版不包含微信登录、云端同步、支付、自动翻译、PDF划线和脑图。微信本地笔记、浏览器试存笔记与Mac数据互不相通；清理应用或浏览器数据可能导致笔记丢失，请勿用作唯一资料库。浏览器可上传图片，不模拟微信拍照权限。

## 微信云存储接入（代码已就绪，环境待开通）

2026-12-08 开发工具已确认当前AppID `wx1aa48b79bd136349` 为“小程序测试号”；云开发按钮提示“测试号 AppId 无法使用当前功能，请填写正式的 AppId”。需要先在微信公众平台注册正式小程序，并将当前微信账号加入管理员/开发者；无需提供AppSecret。

云下载使用微信原生 `wx.cloud.init` / `wx.cloud.downloadFile`，无需另外安装认证SDK。当前config.js仍保留local模式，云环境为空，不会偷偷切换或上传。参考：https://docs.cloudbase.net/quick-start/frameworks/wechat-miniprogram

接通步骤：
1. 在开发工具替换正式AppID，打开云开发，查看当前可选套餐、资源额度和费用。由账号持有人确认协议和任何付费选项，创建环境后记录环境ID。
2. 在云存储为论文目录配置“小程序用户只读、客户端禁止写入/删除”的权限。不能把私人笔记或照片放进论文共享目录。本阶段只导入论文，不开放客户端上传。
3. 执行 `python3 scripts/prepare_cloud_documents.py`，得到UniOcc两份PDF的本地路径、云端cloudPath、大小和SHA256。两份共约8.1 MiB。全量184份约1146.4 MiB，用 `--all` 生成；先核算套餐空间和下载流量。
4. 将清单中的两份文件上传到对应cloudPath，保存返回的真实fileID。写入回执JSON数组，每项包含paperId、kind、sha256、fileID；sha256来自上传前本地校验，不代表已校验远端文件内容。
5. 执行 `python3 scripts/prepare_cloud_documents.py --env 实际环境ID --receipts 回执.json`，验证环境、路径、论文配对和本地SHA256后生成data/cloud-files.js。全量回执需同时指定 `--all`。分批导入会替换映射，需保留此前回执并合并后再导入。
6. 在miniprogram/config.js填入同一cloudEnvId，将documentMode设为cloud。原文与译文均使用云fileID；不会失败后回退到手机无法访问的127.0.0.1。
7. 清除旧PDF缓存，在模拟器及手机验证UniOcc原文与中文、下载进度、下载取消、离线缓存重开和缺文件提示；再导入全量。发布前在项目设置恢复合法域名校验，并在真机确认通过。

回执示意（请使用真实fileID及清单SHA256，不要直接复制占位值）：
```json
[
  {"paperId":"p53","kind":"pdf","sha256":"清单中的完整SHA256","fileID":"cloud://实际环境ID.实际bucket/papers/p53/pdf-哈希前12位.pdf"},
  {"paperId":"p53","kind":"translation","sha256":"清单中的完整SHA256","fileID":"cloud://实际环境ID.实际bucket/papers/p53/translation-哈希前12位.pdf"}
]
```

验证：`node --test tests/*.test.cjs` 和 `python3 -m unittest discover -s tests -p '*_test.py'`。云API目前仅模拟测试，尚未上传文件、开通云环境或完成手机云下载验证。
