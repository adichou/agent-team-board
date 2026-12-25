# BUG-20261225-009 检视归类先走项目目录 catalog 配置默认行，看板数据目录附件 JSON 重新漏进配置变更

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T05:13:41.469Z

## 现象

REQ-20261221-004（4a31c4a9b）让 case-dev-changes 归类先经 f_catalogHit：config 默认谓词按共享扩展名命中任意目录 .json，且 catalogHit 分支先于看板数据目录/条目目录排除执行，agent-team-board/data 下附件 JSON 重进聚合与逐笔配置清单，违反 REQ-20261213-005 SPEC-03 与 REQ-20261218-017 排除口径，config-classify SC-04 稳定红灯；属产品回归非用例过时

## 复现步骤

1.

## 期望行为
