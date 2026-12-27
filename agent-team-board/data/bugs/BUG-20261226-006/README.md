# BUG-20261226-006 版本计划发布成功后 version.json 的 status 仍是 draft，与发布步骤「已置为已发布」不一致 zcode-release-status-bug

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-26T11:01:20.970Z

## 现象

一键发布第⑫步记录「版本计划已置为已发布」，但落盘的 version.json 里 status 仍是 draft；已发布与否实际只由 release.confirmedAt 推导，status 字段没有任何已发布取值

## 复现步骤

1.

## 期望行为
