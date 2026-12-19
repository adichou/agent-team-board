# 设计 — BUG-20261218-024 定时测试失败：延后合回补做完成后补做定时器不再按固定节奏空转

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261212-008（编号已经 `atb list` 核验真实存在）

## 根因分析

BUG-20261212-008 引入的定时器停表用例调用 `liteTimer.t_pendingCount()` 只读接口来判断补做定时器是否停表，而项目当时把 litenvi-node 锁定在 1.2.0，该版本没有提供这个观察接口，用例在虚拟时钟查询处抛出 `TypeError: liteTimer.t_pendingCount is not a function`。接口能力缺失不是用例写错，也不是看板业务代码问题，属依赖版本滞后；litenvi-node 正式版 1.3.0 已提供 `t_pendingCount`。

## 方案

把依赖 litenvi-node 升级到 npm 精确正式版本 1.3.0：`npm install litenvi-node@1.3.0 --save-exact` 更新 package.json 与 package-lock.json，同步维护清单「当前写法登记」与条目 licenses.md，三处使用同一精确版本。不复制库源码、不引入新的库，litenvi-node License 为 MIT，符合开源白名单。升级后 `npm ci` 可复现安装，原定向用例不改断言直接通过，`npm run lint` 零错误零警告。

说明：atb-eslint-plugin 1.2.0 自身精确依赖的嵌套 litenvi-node 1.2.0 是该插件的内部分依赖，不影响本项目直接导入的 litenvi-node 版本（Node 按 import 路径解析到顶层 1.3.0），不在本单处理范围。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
