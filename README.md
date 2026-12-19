# 自动驾驶论文阅读

以 92 篇精选自动驾驶论文（2025-10 至 2026-09）为起点，扩展收录被文库至少3篇不同论文引用的文献。原始精选有中文译文，新增引用文献的译文状态单独显示。界面是简体中文。

## 恢复已有论文（Mac）

实际的 **92篇原文PDF和92篇中文全文译文**保存在 `recovery/local-documents/<论文ID>/`，由 Git LFS 管理；不是只有翻译完成记录。请先安装 Git LFS，再拉取大文件并按照 [Mac恢复说明](recovery/README.md) 校验、创建全新文档库。恢复压缩包以20个 LFS 分卷保存，运行 `python3 recovery/assemble-archive.py` 可合并为 `paper-reader-recovery.zip`。数据库和个人标注不上传 Git，已有文档库不会被恢复脚本覆盖或合并。

## 运行

需要 Node.js 20 或更高。

```bash
npm install
npm run dev
```

浏览器打开 [http://127.0.0.1:43123](http://127.0.0.1:43123)。

生产构建：

```bash
npm run build
npm start
```

`npm start` 同样使用 43123 端口。

## 桌面应用

Linux 版本可以运行 `dist/Paper Reader-0.1.0.AppImage`。首次启动时，若应用数据目录不存在，会将本项目的 `data/local-documents` 复制到 `~/.config/driving-paper-notes/local-documents`；原文件会保留。桌面应用和浏览器版使用独立副本，后续改动不会自动同步。

在 Linux 或 macOS 上构建桌面应用需要 Node.js 22.12 以上（建议 Node.js 24），在项目目录执行：

```bash
npm ci
npm run desktop:linux  # Linux，输出 AppImage
npm run desktop:mac    # macOS，输出 DMG
```

Mac 版应在目标 Mac 上构建；支持 Electron 的平台和 CPU 架构。此项目的 Mac 构建尚未在真实 Mac 上验证，也未配置 Apple 签名或公证。迁移 PDF 时，请在应用关闭状态下，将整个 `local-documents` 文件夹复制到 `~/Library/Application Support/driving-paper-notes/local-documents`。若目标已有数据，请先备份并确认，避免覆盖。

## 怎么用

- **文库**可以按标题、作者、会议、arXiv、要点搜索，并按主题、年份、会议筛选，按最新、最早或标题排序。
- 打开一篇论文后，可以看到中文标题、英文原标题、作者、会议与年份，以及摘要页、PDF、代码或项目页（有链接才显示）。
- 摘要可以中英对照，也可以只看中文或只看英文。宽屏并排，窄屏先显示中文译文。
- 原始 92 篇论文页均有「引用图谱」，以当前论文为中心展示有原文依据的直接引用。可拖动、平移、缩放、按类别筛选，带圈节点可跳转至文库论文。展开「查看引用条目与原文出处」可查看完整条目与 PDF 页码；部分覆盖的图谱会说明范围，遗漏条目不补造年份或关系。原有 OccDriver 图谱保留。
- 页头可以在浅色和深色之间切换。这个选择记在当前浏览器里。

「中文译文」和「一句话要点」随论文数据提供，页面上标了「数据集提供」。论文页面可将来源 PDF 保存到本机或导入已有 PDF，并在页面内阅读。PDF 按原始版式显示，支持适应宽度、缩放、翻页和页码跳转；译文可按需展开。中文全文可以导入已有 PDF 或 UTF-8 文本，原文和译文并排显示；应用不会自动翻译全文。

## 数据

论文元数据在 `data/papers.json`，应用直接导入这份文件。引用图谱在 `data/citation-maps/<论文 id>.json`，按论文 id 读取；图中的边只从当前论文连到被引文献。每条论文记录包含：`id`、`title`、`title_zh`、`authors`、`year`、`date`、`venue`、`arxiv_id`、`abs_url`、`pdf_url`、`official_pdf_url`、`code_url`、`project_url`、`topic`、`topic_secondary`、`abstract`、`abstract_zh`、`summary_zh`、`key_idea_zh`、`doi`、`source`。

这批种子里，`official_pdf_url`、`topic_secondary`、`summary_zh`、`doi`、`source` 为空。界面只在有内容时显示它们。中文译文在 `abstract_zh`，一句话要点在 `key_idea_zh`。

这是精选种子，不是穷尽检索。期刊、部分研讨会，以及收录不足的 NeurIPS、CoRL 论文较少。没有代码链接不代表作者没有开源。

浏览器版 SQLite 数据库及本地文件保存在 `data/local-documents/`；桌面版使用上述独立应用数据目录。二者均不随 Git 提交。请自行备份此目录。来源下载需要网络可访问对应站点；失败时可手动导入 PDF。

## 检查

```bash
npm test
npm run lint
```

## 局限

- 这是阅读工具。这一版没有个人摘要、笔记或导入导出。
- 全文译文需要自行准备并导入；应用不自动翻译 PDF。
- 没有账号，也没有部署好的公开网址。

## 引用图谱数据与核验

图谱数据在 `data/citation-maps/<paperId>.json`，新增节点的 `source` 保存原 PDF 页码和参考条目，`coverage` 标注覆盖范围。只建立当前论文到直接引用的星形连线，不推断被引论文之间关系。

`data/citation-map-audits/` 保存批次遗漏原因与全库证据审计。执行 `python3 scripts/audit-citation-maps.py`（需要 PyMuPDF）可检查题名和年份是否出现在所指原 PDF 页中；它不替代人工书目校勘。`npm test` 检查全部图谱结构、文库链接和已有阅读功能。

图谱随桌面安装包发布，更新数据后需重新运行 `npm run desktop:linux` 或在 macOS 上运行 `npm run desktop:mac`，重启新安装包后生效；仅刷新旧桌面包不会更新其内置图谱。PDF 和译文仍保留在原来的本地文档库。

## 主题引用地图

文库与顶部导航中的「主题图谱」进入 11 个主主题的地图，合并该主题收录论文及其直接引用。节点面积随被本主题不同论文引用的次数增长，箭头从引用论文指向被引论文；被引次数并非全网统计。可搜索定位、筛选类型、拖动缩放，查看前 10 排行及每条引用的原 PDF 出处。相同题名和年份的文献去重，同题不同年份保守分开计数。未解析参考文献可能导致计数偏低。

主题图谱直接使用 `data/citation-maps`，无需联网，更新桌面版本同样需要重新构建安装包。

## 高频引用文献

`data/reference-papers.json` 保存扩展文库，`data/reference-aliases.json` 保存原种子论文的已核对书目别名。文库可单独筛选「新增引用论文」，每篇显示来自原92篇的不同引用来源和PDF状态。相同官方arXiv/DOI或经核对的完整题名版本合并，来源计数去重；未获取的摘要、中文译文不会用占位内容冒充。新增文献自身的参考文献尚未解析，不推断其出边。

`data/reference-import/` 保存候选证据、官方元数据、下载结果与导入记录。`python3 scripts/build-reference-library.py` 根据这些记录重建扩展文库；运行 `node --import tsx scripts/import-reference-pdfs.ts` 将已有PDF登记到本地库，设置 `APP_DATA_DIR` 可导入指定桌面文档库。原始PDF仍在被Git忽略的 `data/local-documents`，单文件上限100MB。明确属于软件仓库/博客等非论文的引用保留在原图谱和审计中，不作为论文加入文库。新增文献默认归入引用它最多的原始主题；出版年份保留参考文献年份，来源为预印本时其提交日期可能更早。

## PDF 划线与批注

在全文阅读的原文或中文 PDF 中选中文字，使用阅读器上方的「黄色高亮 / 保存批注」或「下划线」。批注可选填；点击已有标注可以修改批注，在「标注列表」中可跳页或删除。标注按 PDF 文件身份保存，替换 PDF 不会把旧标注套到新文件上。

标注保存在各论文的 `annotations` 子目录（桌面版位于应用数据目录，网页版位于 `data/local-documents`）；重启后仍保留。备份论文时请包含此目录。标注不写入原 PDF，扫描版需要先经过 OCR 才能选字。

## 图文阅读笔记

每篇论文的全文阅读下方有「我的阅读笔记」。输入 `/` 转换或插入段落、标题、列表、待办、引用和图片；点击块左侧手柄选择类型，拖动手柄排序。支持图片粘贴、图片说明、自动保存和手动保存（⌘/Ctrl+S）。单张图片上限 3MB，整篇笔记保存请求上限 20MB。

正式笔记以 `notes.json` 保存在对应论文的本地文档目录，文字和图片一起保存；与原文、译文、标注一起备份即可。网页版和桌面版仍使用各自数据目录。遇到多窗口编辑冲突时，先复制尚未保存内容，再重新打开论文进行合并。

### 笔记脑图块

输入 `/` 并选择「脑图」，可在文字、图片之间插入手动脑图；双击节点编辑文字，在右侧添加分支或换色，支持拖动、缩放、整理和撤销。脑图节点与其他块一并自动保存到同一个 `notes.json`；图内「保存笔记」也触发整份笔记保存。单图最多 250 节点。删除或转换已有脑图时需要确认。第一版不包含节点关联跳转或自动生成。

## 在 Linux 上同步本次功能

Mac 与 Linux 共用网页版、Electron、PDF标注、图文笔记和脑图源码。更新前先保存本机改动，再执行：

```bash
git pull --ff-only
npm ci
npm run dev
```

浏览器打开 http://127.0.0.1:43123 。需要恢复仓库中的原文和译文时，先安装 Git LFS，再执行 `git lfs install` 和 `git lfs pull`；共184份PDF约1.12GiB。私人笔记保存在各自机器的数据目录，不随Git自动同步。

小程序源码位于 `wechat-demo`。Linux可执行 `python3 wechat-demo/server.py` 并打开 http://127.0.0.1:43132/preview/ 查看浏览器预览。原生微信编译、扫码及发布使用Mac/Windows微信开发者工具；浏览器预览不等同于微信真机。当前AppID为测试号，云环境尚未开通，云下载代码待正式账号接通。

Linux桌面版继续使用 `npm run desktop:linux` 在Linux机器上构建；Mac的`.app`不能直接在Linux运行。

### 本机 AI 精读

在项目根目录的 `.env.local` 设置 `PAPER_GLM_API_KEY` 后重启服务。默认使用智谱 `glm-4-flash`，可用 `PAPER_GLM_MODEL` 指定模型。若已有智谱 Anthropic 兼容配置，服务也可复用对应的环境变量。请勿提交密钥。

从本机打开有文字层的 PDF，点击「精读」，选择生成论文精读或解读当前页。点击生成时会向智谱发送提取的原文，最多前 80 页、每页 6000 字符、合计 48000 字符。笔记和批注不随请求发送。最近一次结果缓存在当前浏览器。引用可跳回 PDF 对照，模型的解释和数字仍需自行核实。

### 扩展论文恢复与对比

在文库点击「论文对比」选择 2–4 篇。四篇示例附整理内容，其余按关键词检索摘要和本地原文前 30 页，点击出处核对。没有对应文件时仍可使用摘要。

在项目根目录安装项目依赖后，使用 Python 3、curl 和 Poppler 的 pdftotext 恢复扩展论文。以下命令会跳过已存在文件，优先使用 open-papers 中随仓库分发的原文，其他文件从公开链接获取。中断后可重新运行，部分下载保存在 tmp/restore。请勿同时运行多个下载实例。

```sh
python3 scripts/restore-originals.py
node --import tsx scripts/register-restored.ts
```

第二条命令将原文登记到网页版。另为桌面应用登记时，把 APP_DATA_DIR 设为该应用的 local-documents 目录。下载结果出现 check title 时请人工核验，未核对的文件不会自动导入。历史导入统计不代表当前电脑上的文件数量。下载脚本不会将原文自动上传到 Git。
