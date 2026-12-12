# 设计 — BUG-20261212-006 分层加载合并后定时任务页签数据不刷新：4 个 cron UI 用例文件在 dev 上挂起超时

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261211-009（看板列表数据分层加载，提交 4311520a；分析轮结论，依据见下）

## 根因分析

分析轮（2026-12-12）的结论，详细证据见 [README](./README.md) 的「问题现象」：

- REQ-20261211-009 的 SPEC-03 把每 2 秒的主刷新改成只在需求模块执行（`scripts/web/actions/board.mjs` 的 `tickPoll`）。
- 定时任务的数据请求只挂在主刷新链末尾（`board.mjs` 的 `poll` → `scripts/web/app.js` 的 `f_refreshCronTasks`）。
- 页签自己的进入路径不取数：`setBatchMode` → `refreshBatch` 在定时任务模式下直接返回（`scripts/web/actions/app.mjs`）。

REQ-20261211-009 的规格与用例只核对了「离开需求模块后主刷新停、切回立即拉」，没有核对「原本搭主刷新便车取数的页签，进入时自己取不取数」，所以合并后漏出。

同类波及：AI 开发 / 分析 / 总结 / 翻译页签与全局面板「进入取一次、停留期间不更新」，靠主刷新链顺带更新的数据在主刷新停拍后不再变化。人工已定口径 A「轻量刷新」：停留期间每 2 秒只刷新当前页签自己的数据，主刷新链照旧暂停（README EXPECT-02）。

## 方案

修复思路（供开发参考，具体实现由开发决定）：

1. **定时任务页签进入即取数**：`scripts/web/actions/app.mjs` 的 `refreshBatch` 在定时任务模式下不再直接返回，改为调用页签自己的取数（`scripts/web/app.js` 的 `f_refreshCronTasks`）；这样 `setBatchMode`（点页签）与 `setView('runs')`（离开再回来）两条进入通道都会取数（SC-01、SC-02）。
2. **轻量刷新节拍**：`scripts/web/actions/board.mjs` 的 `tickPoll` 在非需求模块时不再只短路返回，改为调用一个只刷新「当前页签 / 开着的全局面板自己数据」的轻量链；主刷新链的请求保持停拍。需求模块维持现状，不重复请求（SC-04 至 SC-08）。
3. **失败提示文案**：`scripts/web/app.js` 定时任务面板的失败提示改为「重新进入页签后重试」，`scripts/web/i18n.js` 同步英文（SC-03、SC-10）。
4. **浏览快照**：`applyViewSnapshot` 的模式白名单加入 `cron`（SC-09）。

不在本单：定时发布提醒在非需求模块的检测（人工答复单独登记）。


**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
