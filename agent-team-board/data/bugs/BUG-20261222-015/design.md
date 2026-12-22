# 设计 — BUG-20261222-015 删除根文档「暂不进 dev」反向声明（atb:root-docs-hold）：带回主仓的路径连同卡死风险一并下线

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261221-008（翻转根文档收口默认值时新增 `atb:root-docs-hold` 反向声明与 `f_heldRootDocsOf` 解析，设计文档「方案」第 1、2 条）。它复用的带回机制来自更早的 REQ-20261213-003（未登记根文档带回主仓）；修复阶段用 `git log -S` 复核后再定最终归属

## 根因分析

这不是实现错误，是特性本身与当前产品方向不符：

- 声明把根文档改动送回「带回主仓保持未提交」的路径，而这条路径在主仓文件后续被改时没有出路（BUG-20261222-014 的卡死就发生在这里）。
- 默认值翻转后它已无实际使用者，却让代码里多一条需要维护和测试的分支。

## 登记时统计的引用位置（修复阶段以实际检索为准）

源码与文档：

- `scripts/lib/worktree.mjs`：`f_heldRootDocsOf`、路径分组的 `heldRootDocs` 参数、回执去向 `held`
- `AGENTS.md`、`AGENTS_en.md`：「根第一层文档收口去向」一段
- `skills/atb-req/SKILL.md`、`skills/atb-req/closeout.md`、`skills/atb-req/batch.md`

测试（5 个文件）：

- `scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs`
- `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`
- `scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs`
- `scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs`
- `scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs`

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
