# 设计 — BUG-20261201-001 删除 hooks 目录下的 claud.josn

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261126-001（统一 npm 包交付时新增 `.claude-plugin/plugin.json` 与 `hooks/claude.json`，并在清单里接线；已用 `git log -- hooks/claude.json` 核验该文件的引入提交属于此单）

## 根因分析

不是代码缺陷。REQ-20261126-001 按「三宿主都提供守卫」的目标加了 Claude 专用配置，人工随后确认 Claude 不需要这份守卫，于是整体撤除。处理方式只有两步：删除 `hooks/claude.json`，删除 `.claude-plugin/plugin.json` 的 `hooks` 字段；同时淘汰只为这份配置服务的守护用例（见 test-cases.md「用例影响」）。不涉及开源选型。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
