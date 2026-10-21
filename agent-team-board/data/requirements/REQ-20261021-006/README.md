# REQ-20261021-006 统一 environment 导出浏览器测试能力

- 状态：submitted（待人工接受）
- 创建：2026-10-21T08:46:46.995Z

## 描述

删除独立 files 入口，由 environment.mjs 统一向调用方导出 openBrowserEnvironment，迁移项目与库测试导入并验证无需 Playwright 依赖。

## 验收标准

- [x] 独立 files.mjs 不存在，目录复制继续作为浏览器装配内部方法。
- [x] environment.mjs 同时提供 buildMockEnvironment 与 openBrowserEnvironment，原环境导出保持可用。
- [x] 项目和库测试、README 示例从 environment.mjs 导入浏览器装配。
- [x] 内部复制与路由助手不从 environment.mjs 导出，库不强制依赖 Playwright。
- [x] 覆盖率与项目全量结果归档（全量仍有失败，详见测试报告）。

本需求没有界面变更；保留 playwright.mjs 承载浏览器实现，由 environment.mjs 重导出。
