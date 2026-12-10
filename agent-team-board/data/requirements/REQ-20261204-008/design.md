# 设计 — REQ-20261204-008 AI 测试上报状态为已测试、测试中

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

看板「待测试」档此前一律按「开发中 + 已上报」渲染，分不清 AI 测试正在测（测试中）还是已测完等人确认（已测试）。本需求把 AI 测试运行账本（runtime/test/runs）里的进展上报为可见状态：接口下发 `testState`（testing / tested），看板卡片与详情按三态展示，队列过滤口径与展示一致。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为既有前后端的状态字段装配与展示，全部沿用项目自研代码与既有 CSS 变量，未引入新的第三方库（无合适开源库可直接提供该业务状态，引入成本高于自研），不创建 licenses.md。

### 开发轮已落地的主体（此前的开发上报）

- 服务端：`scripts/lib/test-store.mjs` 新增 `f_testStateOf` / `i_attachTestStates`——按每个条目最新一条运行记录判定 testing / tested，并要求运行领取时的上报时间（`reportedAt`）与条目当前上报时间（`agentCompletedAt`）一致；看板服务（/api/board、/api/item 及下属 bugs）经该出口装配字段，无标记的条目不带 `testState`。
- 前端：`scripts/web/app.js` 卡片徽标、抽屉头部标记、提示条三态；`scripts/web/i18n.js` 中英对照（测试中→Testing、已测试→Tested 及两条提示条、悬停说明）。
- 队列：`f_holdReason` 的 done 分支已按上报时间一致性拦「本次上报已做过 AI 测试」/「合回待处理」。

### AI 测试轮修复（本轮开发，2026-12-06）

- 问题：SC-20 红灯——`f_holdReason` 的 reserved（在途）分支无条件返回「AI 测试在途」，人工在 AI 测试期间重新上报（上报时间已变化）后，旧在途运行仍把条目拦在队列外，与看板 `testState` 的判定（旧运行不再构成标记、回到「待测试」）分叉。
- 修复：`scripts/lib/test-store.mjs` `f_holdReason` 的 reserved 分支补齐与 done 分支相同的一致性核对——运行的上报时间与条目当前上报时间一致才拦「AI 测试在途」，不一致返回可领（null）。真实派发仍由条目认领锁把守：旧子代理还持锁时新领取按「条目认领锁被其他会话持有」跳过；旧子代理收尾走 done 会被 `f_finishDone` 的上报时间核对拦下并指引改用 `atb test fail`，因此旧运行不会误合回。
- 影响面：仅队列判定（领取、指定领取准入、核对计数、看板队列分区共用 `f_holdReason`）；在途运行的并发上限与面板「在途」展示不变——旧运行作为进程事实仍真实在途，只是不再拦队列。不改用例、不改 lint 配置。

## 风险与边界

- 旧在途运行在人工重新上报后无法用 done 收尾（会被拦），需子代理按指引改交 fail——该口径为既有行为（`f_finishDone`），本轮未改动。
- 运行账本缺失或 run.json 损坏按「无运行记录」降级，看板不受影响（`f_latestRunByItem` 既有读取口径）。


**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
