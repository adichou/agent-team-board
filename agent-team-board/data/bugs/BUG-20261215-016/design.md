# 设计 — BUG-20261215-016 Swift 技术栈指引引用未随插件分发的 ut-swift 技能

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261031-001（引入了对个人技能 ut-swift 的「环境有则先读」软引用）

软引用最早出现在提交 `af9e3d59`（REQ-20261031-001）：当时写在 `skills/litenvi-refine/references/swift.md` 和 `skills/litenvi-dev/SKILL.md` 里。REQ-20261211-010（提交 `7759efc2`）做技能重组，把这两份内容拆成现在的 `skills/atb-refine/tech/swift.md` 和 `skills/atb-dev/tech/swift.md`，这句话原样带了过来，位置没有再变过。

两个条目都已用 `atb show` 核验存在。REQ-20261031-001 的设计文档里写明这是有意为之：「不假定 ut-swift 在所有机器可用；当前环境可用时先读取」。所以根因不是手误，而是当时按「作者本机可用」做的取舍没有随插件对外分发而调整。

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
