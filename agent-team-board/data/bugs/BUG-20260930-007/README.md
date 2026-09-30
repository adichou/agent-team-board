# BUG-20260930-007 queryProcessing 判定已废弃的 processed 字段，VALID 构建永远判为处理中

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-09-30T07:21:41.145Z

## 现象

实测证据（2026-09-30 cam-media-man 现场）：GET /v1/builds?filter[preReleaseVersion.version]=1.1.0&filter[version]=1790731970 返回 HTTP 200、1 条构建，attributes 中 processingState=VALID（处理完成），而 processed 字段不存在（undefined）——ASC builds 资源已将 processed 布尔迁移为 processingState 枚举。根因：release-apple.mjs queryProcessing（:1007-1008）以 attrs.processed === true 判定完成，永远为 false，VALID 构建被误判为 PROCESSING，轮询直至 10 分钟超时，看板内测任务卡在『等待 ASC 处理』。修复：改判 attrs.processingState（VALID/INVALID/其他=PROCESSING），一行级改动。该判定自 REQ-20260929-004 引入以来从未在真实 ASC 响应上验证过。

## 复现步骤

1.

## 期望行为
