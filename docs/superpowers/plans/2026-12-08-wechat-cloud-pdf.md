# 微信云存储 PDF 接入实施计划

> 使用 superpowers:executing-plans 在当前会话实施。

**Goal:** 手机通过微信云存储读取原文和中文PDF。
**Architecture:** 配置显式选择local/cloud；云下载适配现有PDF校验和缓存；管理端离线生成文件清单，不将凭证放进小程序。
**Tech Stack:** 微信原生wx.cloud、Node测试、Python清单工具。
**Spec:** docs/superpowers/specs/2026-12-08-wechat-cloud-pdf-design.md

## Global Constraints
保留4份缓存、下载进度、取消和笔记；不开通付费、不上传发布；环境开通和真实下载必须另行核验。

## Review Focus
未配置环境、缺失fileID、云接口失败、下载中取消、原文译文混用：通过下载适配器与现有缓存测试覆盖。

### Task 1 云下载适配
- [x] 新增cloud.test.cjs，验证云初始化、fileID选择、错误、取消和local回退。
- [x] 新增lib/documents.js，提供download(paper,kind,options)，返回statusCode与tempFilePath；config增加documentMode/cloudEnvId；data/cloud-files.js保存fileID映射。
- [x] pdf.js调用下载适配器，app.js初始化云环境；保留所有缓存逻辑。
- [x] node --test wechat-demo/tests/*.test.cjs。

### Task 2 可校验的上传材料
- [x] scripts/prepare_cloud_documents.py只扫描92篇白名单，校验本地文件SHA256；默认生成UniOcc两份上传清单，--all生成全量；以内容哈希命名云端路径。
- [x] 工具支持从控制台导出的fileID映射生成cloud-files.js，拒绝未知ID、跨环境和不完整的论文对。
- [x] 运行默认及全量清单校验，记录文件大小；补充环境开通、权限和真机检查指引。

### Task 3 环境接通
- [ ] 查看微信开发工具云开发状态，不代用户接受协议或付费。
- [ ] 获得环境ID和两份fileID后配置云模式；模拟器及手机验证UniOcc原文和译文，然后导入全量。

只提交本次明确相关文件；当前混合工作区不自动commit或push。

进展：云下载适配9项Node测试及回执校验3项Python测试通过。默认UniOcc两份8.1MiB，全量184份1146.4MiB均完成本地SHA256校验。
环境阻碍：开发工具详情确认wx1aa48b79bd136349是小程序测试号，云开发明确拒绝；等待正式AppID。未开通付费、上传论文或发布代码。

独立复查：发现分批导入覆盖旧映射和空bucket问题，新增失败测试后修复；12项测试通过。云SDK真机行为等待正式AppID验证。
