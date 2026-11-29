# 设计 — BUG-20261129-006 上报测试报告时不再要求 Agent 填写覆盖率，避免把未测量记成 0%

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：未定位（排查过程：`atb report --coverage` 参数与基本信息页「最近报告」的百分比展示早已存在，登记时未追溯是哪个需求首次引入；AGENTS.md「TDD 与收口」一节与 SKILL.md 的 CLI 速查里仍把 `--coverage N` 写成上报示例，修复时需一并核对并改写）

## 根因分析

登记时的初步观察（修复阶段复核后补充结论）：

1. `atb report` 的 `--coverage` 是 Agent 自报的一个数字，系统不做任何测量，也不校验它是否真的测过。`scripts/lib/core.mjs` 的上报函数只区分「没传」（存空）和「传了数字」（原样保存），0 是合法数字，于是被当成实测值。
2. 批量开发的提示模板（`scripts/lib/batch.mjs`）直接示范 `report <ID> --coverage <N>`，Agent 为了让命令「完整」容易顺手填 0。
3. 基本信息页与 `atb show` 原样展示 `lastReport.coverage`，没有任何「自报、未核实」的标注。


## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
