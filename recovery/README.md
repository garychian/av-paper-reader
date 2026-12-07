# Mac 论文文件恢复

本目录包含实际的 **92 篇原文 PDF + 92 篇中文正文全文译文 PDF**，重点20篇全部齐全。不是只有完成记录，也不把中文摘要算作全文。译文页数和 SHA-256 与 `translations/final-store-audit.json` 全部匹配；原文校验值为恢复时计算。部分中文正文版不包含参考文献或附录，页数可与原文不同。

## 从 Git 获取实际文件

Mac 安装 Git LFS（例如 `brew install git-lfs`），然后：

```sh
git lfs install
GIT_LFS_SKIP_SMUDGE=1 git clone https://github.com/garychian/av-paper-reader.git
cd av-paper-reader
git -c lfs.activitytimeout=600 lfs pull
python3 recovery/restore.py
```

已有 clone 则先正常 `git pull`，再 `git -c lfs.activitytimeout=600 lfs pull`（较长超时用于慢速网络）。校验失败时不要使用 LFS 指针文本代替 PDF。

- `local-documents/<ID>/pdf.pdf`：原文
- `local-documents/<ID>/translation.pdf`：中文正文全文版
- `translations/`：找到的译稿、构建脚本、素材清单和原核验记录；未补造缺失的译稿源目录
- `build-assets/`：按已有 `assets.json` 明确引用的最终图表和公式素材；不包含临时渲染、核验拼图和缓存
- `manifest.json`：每个恢复文件的来源、类型、大小、页数和 SHA-256
- `missing.txt`：PDF缺失清单（92篇内无缺失）

## 让阅读器识别恢复文档

应用依赖文档登记记录，单纯复制 PDF 不够。先退出应用，使用下列命令创建**全新目录**以及仅含184条文档登记的全新数据库：

```sh
python3 recovery/restore.py --destination "$HOME/paper-reader-restored/local-documents"
```

如果目标目录已存在，命令会拒绝操作；不会覆盖、合并或导入旧数据库，也不会导入个人标注。校验脚本只依赖 Python3 标准库。

网页源码版可在启动时指定目录：

```sh
APP_DATA_DIR="$HOME/paper-reader-restored/local-documents" npm run dev
```

桌面版先退出应用并备份其现有数据目录，再将新文档目录用于桌面版实际配置的文档存储位置。Electron 默认是应用 userData 下的 `local-documents`；不要覆盖已有数据库。如需保留现有文库及个人标注，请在应用中按论文导入本目录 PDF。

## 恢复包和构建资料

`paper-reader-recovery.zip` 是适合 Git 的恢复包（Git 中以 `archive-parts/` 下20个约64MiB的 LFS 分卷保存，避免长连接中断后整包重传），包含本目录内容（不嵌套 ZIP 自身），排除了数据库快照、密钥、个人标注、临时文件、应用安装包和依赖。它与本机 Downloads 下保留的完整私人恢复包不同，后者包含各自独立的数据库快照，不上传 Git。

译稿构建脚本原样保留，部分原脚本依赖 Linux 字体和目录。构建用图表素材从原 `tmp/pdfs` 精选保存到 `build-assets`；若要重建，应先在独立项目工作副本中把这些素材复制到脚本原期望的 `tmp/pdfs`，把原文放入 `data/local-documents`，再准备字体/Python依赖。恢复现有 PDF 无需执行构建或重新翻译。

`manifest.json` 记录恢复载荷，不递归记录自身、恢复工具、README 或 ZIP；ZIP SHA-256 另记录在 `archive.sha256`。

## 合并 Git 中的恢复压缩包

直接使用 `local-documents` 中的 PDF 无需合并压缩包。需要完整 ZIP 时，在 `git lfs pull` 后执行：

```sh
python3 recovery/assemble-archive.py
```

脚本依据 `archive-parts.json` 核验20个分卷，然后在 `recovery/paper-reader-recovery.zip` 生成与本地 Git 专用恢复包 SHA-256 一致的 ZIP。已存在且一致时只核验；不一致则拒绝覆盖。Mac 不需要第三方解压/分卷工具。完整私人恢复包仍只保留在原 Downloads 路径，不上传数据库及标注。
