# BUG-20261024-001 npm test 偶发红：action.test.mjs 聚合器子进程 stdout 超 spawnSync 默认上限被截断，网络审计/用例汇总行丢失按文件判红

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-24T01:38:31.257Z

## 现象

复现：node scripts/tests/action.test.mjs 连续多轮各有 1-3 个子用例文件（如 guard-edges-req-20261014-001.mjs、form-search-migration.mjs、build-edit-migration.mjs、guard-commit-gate-req-20260917-002.mjs，逐轮不同）报「网络隔离失败：未执行网络审计」并附「文件级失败：未产出用例汇总」，单独执行同文件全部通过（exit 0 且 NETWORK_MOCK_SUMMARY/CASES_SUMMARY 齐全）。归因方向：action.test.mjs 用 spawnSync 默认 maxBuffer（1MiB）收集子进程 stdout，MIGRATION_CASES/CASES_SUMMARY 等大 JSON 行使部分文件输出在 1MiB 边缘波动，超限即 result.error + stdout 截断 → 两行汇总同时丢失 → 判红。run-all 重试一次仍可能红（本轮两次全量均红）。子用例本身 0 失败，纯聚合层问题。修复方向：spawnSync 显式加大 maxBuffer 或子进程汇总改走 stderr 末行/文件句柄。REQ-20261023-003 第 3 批实施期间发现（本批未改动 web-actions/action.test.mjs，git status 核对在案）；第 2 批 test-report 已记录同现象按偶发处理。

## 复现步骤

1.

## 期望行为
