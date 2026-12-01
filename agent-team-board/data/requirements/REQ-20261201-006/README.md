# REQ-20261201-006 文档与翻译增加 API 文档检测：Node 项目自动生成 API-bin 与 API-export 初稿，AI 总结查漏补缺后随文档合并入库

- 状态：submitted（待人工接受）
- 创建：2026-12-01T02:02:35.787Z

## 描述

Node 项目的 tests 目录下有 export 或 bin 子目录时，说明项目对外发布接口（bin 是命令行，export 是 JS 接口）。文档与翻译这一步要自动检测并生成 API-bin.md、API-export.md（中英文）初稿：export 部分用 api-extract.mjs 按 package.json 的 exports / main 配置导出无前缀或 t_ 前缀的方法与成员及其入参、出参、报错说明；bin 部分取命令的 help 输出结构化成 Markdown。再由 AI 总结对初稿查漏补缺，缺失或多余的地方列出来让人确认修改方案，最后随文档合并提交并合入本地 main。

## 验收标准

- [ ] （待补充）
