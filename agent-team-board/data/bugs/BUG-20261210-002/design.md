# 设计 — BUG-20261210-002 条目退回停放后重新认领沿用过期的起点提交，用例保护把随 dev 同步带入的删除误判为本单删除

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261125-005（独立工作区生命周期落地时只在创建路径写 `baseCommit`，复用/重建路径没有更新入口，过期起点由此产生）；BUG-20261129-002 在其上引入 `f_deletedOnTarget` 判定时以「起点提交里有此文件」为证据，未校正过期起点，使过期起点转化为误拦。两个编号均经 `atb list` 核验存在。

## 根因分析

1. **起点提交只在创建时写入。** `scripts/lib/worktree.mjs` 的 `i_ensureWorktreeForClaim`：
   - 复用路径（目录有效且有旧记录）只更新 `state`、`targetBranch`、`reason` 并同步目标分支，从不改 `prev.baseCommit`；
   - 重建路径（目录缺失后重建）写 `baseCommit: prev?.baseCommit || targetTip`，优先沿用旧记录值——而重建出的工作区内容已经硬重置到当次目标分支最新提交，旧起点与内容不一致。
   于是只要条目退回过一次，起点提交就永远停在第一次认领时的值。
2. **用例保护拿起点提交当证据。** `scripts/lib/case-protection.mjs` 的 `f_deletedOnTarget` 判定「删除是否随目标分支同步带入」要求四项证据同时成立：工作区里没有该文件、工作分支当前提交里没有、**认领时的起点提交里有**、目标分支最新提交上没有。第三项的语义是「最近一次认领那一刻它确实随目标分支带进了工作区」；起点过期后，晚于首次认领才诞生、又随同步进过工作区的文件永远无法满足这项证据，删除被误判为本单改动。
3. **基线刷新兜不住。** 重新认领时的基线刷新（`f_refreshSyncedFiles`）只在「工作区当前提交里没有该文件」时把 dev 已删除文件的条目移出对照清单；本 Bug 的时序是删除发生在重新认领**之后**、上报**之前**，期间没有认领动作，刷新没有机会介入，判定只能落到上报时的 `f_deletedOnTarget` 上。

实例与人工决策留痕：`runtime/holds/decisions/REQ-20261202-002.md` 第 1 轮（人工选「校正起点」并建议登记本 Bug）、run-20261210-905 拦截记录。

## 方案

修正 `i_ensureWorktreeForClaim` 的两条重新认领路径，让起点提交回到「最近一次认领时目标分支最新提交」的语义：

1. **复用路径**：认领时已读到目标分支最新提交（`targetTip`），在复用分支里把 `prev.baseCommit = targetTip` 后随记录保存（无论同步是否成功，认领事实已发生，起点以当次认领为准）。
2. **重建路径**：`baseCommit` 直接取 `targetTip`，不再优先沿用 `prev.baseCommit`——重建的工作区内容就来自 `targetTip`，两者本应一致。
3. **不改保护判定**：`f_deletedOnTarget` 四项证据与其余逻辑保持原样；起点更新后四项证据在真实场景下自然成立，误拦消除。本单自己修改、删除受保护用例的拦截边界不变（既有用例 BUG-20261129-002 SC-03、BUG-20261129-001 SC-03/SC-07 守护）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：**无合适开源库——这是本产品自有工作区
账本（runtime/workspaces 记录）的字段语义修正，属仓库自身业务逻辑，通用开源库不覆盖**。引入开源库须在
条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），未使用开源库的条目不创建该文件。

## 实施记录（2026-12-11 开发轮）

按方案落地，全部改动在 `scripts/lib/worktree.mjs` 的 `i_ensureWorktreeForClaim` 内：

1. **复用路径**（目录有效且有旧记录）：在更新 `state`、`targetBranch`、清除 `reason` 之后、同步目标分支之前，新增 `prev.baseCommit = targetTip` 并随记录保存——放在 try 之前保证同步冲突时起点同样更新（认领事实已发生，与方案口径一致）。
2. **重建路径**（目录缺失后重建）：`baseCommit` 由 `prev?.baseCommit || targetTip` 改为直接取 `targetTip`，附注释说明重建的工作区内容本就来自 targetTip（工作分支缺失时建在 targetTip、残留时已硬重置到 targetTip）。
3. **保护判定未动**：`scripts/lib/case-protection.mjs` 的 `f_deletedOnTarget` 与其余逻辑零改动；本单自己修改/删除受保护用例的拦截边界不变。

验证（litenvi 口径，均在条目工作区根执行）：

- 修复前：`node --test scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` 3 例全红（`ERR_ASSERTION`，失败点与分析文档记录一致——SC-01/SC-03 起点仍为旧值、SC-02 回执被「用例保护检查未通过」拦下）。
- 修复后：同命令 3 例全绿（pass 3 / fail 0，退出码 0）；`npx eslint --max-warnings 0 scripts/lib/worktree.mjs scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` 退出码 0。
- 相邻保护语义回归：`node --test` 运行 worktree-lifecycle-req-20261125-005、receipt-dev-deleted-bug-20261129-002、requeue-baseline-bug-20261128-007、baseline-stale-entries-bug-20261129-001、report-confirmed-cases-req-20261125-001 五个既有测试文件共 87 例全部通过（退出码 0），「本单自己删除仍拦下」等边界未被放宽。
- 开发阶段未新增用例，无需更新 test-cases.md；未引入开源库，不创建 licenses.md。

- 起点更新只影响 `f_deletedOnTarget` 的第三项证据与条目详情展示（`i_worktreeView` 的 `baseCommit` 字段），不参与合回、快进等 Git 流程（合回基线另有 targetTip 口径），影响面小。
- 异常边界保持原判定：起点更新后若某文件仍被拦（如本单工作分支上真有该文件的改动、或同步冲突未解决），说明确有本单改动或冲突待处理，照常走恢复/交回分析路径，不属于误拦。
- 同步冲突（认领时合并失败）场景下起点也按当次认领的目标分支最新提交记录；此时 `f_deletedOnTarget` 其余证据（工作分支当前提交、目标分支最新提交）仍按事实判定，不因起点更新而放行本单改动。
- 无界面改动，不需要 ui-demo.html。
