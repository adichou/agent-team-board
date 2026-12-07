# 设计 — BUG-20261208-003 隔离合并把内容已在 main 的提交报成冲突：补丁已随发布文档进入 main，但只认提交 hash，重试永远失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：未定位（排查过程：问题出在 `scripts/lib/build-git.mjs` 的 `i_mergeIsolatedIntoMain`——重放前只做两种幂等判定：原始提交本身是 main 的祖先，或该提交在 `merge.replays` 里登记过的重放提交是 main 的祖先；两者都不满足就直接 `cherry-pick -x`，冲突即中止。文档合并步骤的重放证据记在 `docsMerge.replays`，两边不互通。这段幂等判定由哪个条目引入尚未逐条追溯，修复阶段补齐）

## 根因分析

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
