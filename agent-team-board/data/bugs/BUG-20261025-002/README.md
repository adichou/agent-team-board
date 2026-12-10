# BUG-20261025-002 npm test 间歇红：settings-factory-completion 与 guard-commit-gate 两用例 litenvi vm SIGSEGV，临时跳过待根治

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-25T08:56:32.706Z

## 现象

web-actions/settings-factory-completion.mjs 与 cli-actions/guard-commit-gate-req-20260917-002.mjs 在 litenvi-node 工作区（file:../litenvi-node，含未提交 vm 底层重构）+ Node 22.12.0 下约 1/3 概率 SIGSEGV（exit 139）；其余 vm 用例实测稳定（0/4 崩）。干净 HEAD litenvi 下两文件因依赖工作区新模块 100% ERR_MODULE_NOT_FOUND，无法回退。临时措施：action.test.mjs 显式跳过清单（本单号），输出跳过行；根治选项：litenvi-node 稳定后移除跳过，或按 REQ-20261024-001 模式迁 process 后端。

## 复现步骤

1.

## 期望行为

npm test 在环境层 vm SIGSEGV 根治前稳定绿，且跳过状态响亮可核对、不静默。

## 处置结果（2026-10-27 复工收口，依 hold 第 1 轮人工决策）

- q1 暂不需要立「迁 process 后端」另单；q2 短期口径**维持整类跳过**（接受 456 用例零覆盖缺口）。
- 无生产行为改动：既定跳过契约已在仓（eefab17，`skipUnstableVm = true` + 响亮计数）。
- 补守卫 `scripts/tests/bug-20261025-002.test.mjs`（S1-S4）：锁定 exit 0 + 跳过行/统计行响亮输出
  + 计数与子目录实况一致（88）+ 旗标静态在位 + 写明移除条件；根治解除跳过时须同步更新本守卫。
- 根治动作（litenvi-node 稳定 / Node 24 / 迁 process 后端）另行显式发起，不在本单范围。
