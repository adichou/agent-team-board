# 设计 — BUG-20261218-018 BUG-20261218-013 合回后 worktree-cleanup 命令恒报成功且退出码为 0，主干全量测试新增 31 条失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261218-013（已合入 fix-timer，提交 39ee05b7c）。该单把收口锁改为异步，但同步包装 i_retryWorktreeCleanup 的调用方 scripts/atb.mjs 没有加 await，导致 worktree-cleanup 命令恒报成功；另有 7 条测试夹具没有随新增的构建同源校验适配。失败清单与根因见 README.md。BUG-20261218-011、005 经核实与本批失败无关。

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
