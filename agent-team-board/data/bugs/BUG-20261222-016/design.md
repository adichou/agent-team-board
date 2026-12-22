# 设计 — BUG-20261222-016 依赖库调试未覆盖条目工作区：Agent 在 worktree 开发 JS/TS 条目时仍用已发布版本的三方库

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-004（设置模块支持配置依赖库本地调试模式；状态 merged，已 `atb show` 核验存在）

该单引入了依赖库调试机制：设置页配置三方库父目录与各库开关，开启时在**项目根**执行 `npm install --no-save <开发目录…>`（`scripts/lib/dep-debug.mjs`）。机制的适用范围只到项目根的 `node_modules`，没有考虑 Agent 开发用的条目工作区——git worktree 的 `node_modules` 独立且不入库，认领时也不会把项目根的调试链接带过去。

后续条目补过相邻位置：收口验证的检出目录在安装依赖后会恢复调试链接（BUG-20261218-005）。缺口只剩条目工作区本身。发布前主测试与打包用的隔离目录（`build-main-test.mjs`）按锁文件安装、不带入调试链接，是其设计目标（只按已提交内容复现发布形态）所要求的正确行为，不属于本 Bug。

## 根因分析

（开发阶段补充。）登记时的初步定位：

- 依赖库调试的应用入口只有项目根：`i_applyDepDebug(projectRoot, dataDir, desired)` 以项目根为安装目标，没有工作区参数。
- 条目工作区的创建与同步（`scripts/lib/worktree.mjs` 的认领 / 同步 dev 流程）不安装依赖，也不读任务设置的 `depDebug`（`{ parentDir, deps }`，见 `scripts/lib/task-settings.mjs`）。
- Agent 侧的开发技能（`atb-dev` 及其 worker 规范）没有「工作区内对齐依赖库调试」的指引，Agent 只能自行判断，结果因执行者而异。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
