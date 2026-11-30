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

## 怎么用

- **文库**可以按标题、作者、会议、arXiv、要点搜索，并按主题、年份、会议筛选，按最新、最早或标题排序。
- 打开一篇论文后，可以看到中文标题、英文原标题、作者、会议与年份，以及摘要页、PDF、代码或项目页（有链接才显示）。
- 摘要可以中英对照，也可以只看中文或只看英文。宽屏并排，窄屏先显示中文译文。
- 页头可以在浅色和深色之间切换。这个选择记在当前浏览器里。

「中文译文」和「一句话要点」随论文数据提供，页面上标了「数据集提供」。PDF 在新标签页打开，这里不翻译 PDF 全文。

## 数据

论文元数据在 `data/papers.json`，应用直接导入这份文件。每条记录包含：`id`、`title`、`title_zh`、`authors`、`year`、`date`、`venue`、`arxiv_id`、`abs_url`、`pdf_url`、`official_pdf_url`、`code_url`、`project_url`、`topic`、`topic_secondary`、`abstract`、`abstract_zh`、`summary_zh`、`key_idea_zh`、`doi`、`source`。

这批种子里，`official_pdf_url`、`topic_secondary`、`summary_zh`、`doi`、`source` 为空。界面只在有内容时显示它们。中文译文在 `abstract_zh`，一句话要点在 `key_idea_zh`。

这是精选种子，不是穷尽检索。期刊、部分研讨会，以及收录不足的 NeurIPS、CoRL 论文较少。没有代码链接不代表作者没有开源。

## 检查

```bash
npm test
npm run lint
```

## 局限

- 这是阅读工具。这一版没有个人摘要、笔记或导入导出。
- PDF 在新标签页打开，应用不翻译 PDF 全文。
- 没有账号，也没有部署好的公开网址。
