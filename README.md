# 自动驾驶论文阅读

本地阅读 92 篇已核对的自动驾驶论文（2025-10 至 2026-09），并对照数据集里的中文译文。界面是简体中文。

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
- 论文页有「引用图谱」。有地图数据时，以当前论文为中心画出它直接引用的文献，可拖动、平移、缩放，并按引用角色筛选。目前只有 OccDriver（p121）；其中 CorrectAD 可打开文库中的 p132，其余被引文献不在这批文库里，不能跳转。没有地图的论文显示「暂无引用图谱」。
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
