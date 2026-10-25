# BUG-20261025-002 npm test 间歇红：settings-factory-completion 与 guard-commit-gate 两用例 litenvi vm SIGSEGV，临时跳过待根治

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-25T08:56:32.706Z

## 现象

web-actions/settings-factory-completion.mjs 与 cli-actions/guard-commit-gate-req-20260917-002.mjs 在 litenvi-node 工作区（file:../litenvi-node，含未提交 vm 底层重构）+ Node 22.12.0 下约 1/3 概率 SIGSEGV（exit 139）；其余 vm 用例实测稳定（0/4 崩）。干净 HEAD litenvi 下两文件因依赖工作区新模块 100% ERR_MODULE_NOT_FOUND，无法回退。临时措施：action.test.mjs 显式跳过清单（本单号），输出跳过行；根治选项：litenvi-node 稳定后移除跳过，或按 REQ-20261024-001 模式迁 process 后端。

## 复现步骤

1.

## 期望行为
