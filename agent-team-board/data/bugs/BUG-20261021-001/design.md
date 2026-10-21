# 设计 — BUG-20261021-001 需求列表刷新后排序选择器为空，未回显已记忆排序

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260908-002（所有列表提供排序功能；`atb list` 核验存在、状态 done）
- 归因依据：排序选择器初始化链路由该条目引入——`actions/app.mjs` `state.reqSort` 注释、
  `actions/board.mjs` 列表排序段、`index.html` `#reqSort` 注释均标注 REQ-20260908-002；
  `git log -S "reqSortSel.value = state.reqSort"` 命中巨型 squash 合并提交（6f2ead6），
  无法按单提交归因，故以代码内条目标注 + `atb list` 核验收口。

## 根因分析

`index.html` 中 `/actions/bridge.mjs` 为 `type=module`（deferred），晚于同步脚本 `/app.js`
执行。app.js 顶层 `const state = window.ATBActions?.app?.createState() || {}` 在桥就绪前
求值得空对象，随后 `reqSortSel.value = state.reqSort` 把 `#reqSort` 置为空串（HTML 默认
选项也被清掉）。boot（等 `atb:actions-ready` 后）经 action 恢复 localStorage 记忆写入
`state.reqSort`，但此后无任何代码回写选择器——刷新后排序选择器显示为空，不回显记忆值。
交互路径（change 事件）不受影响，仅「boot 恢复记忆」缺回写。

## 方案

View 层收敛回写：`app.js` `syncReqSortVisibility()`（renderBoard 与 setView 均调用）在
同步显隐的同时，`state.reqSort` 有值时回写 `#reqSort.value`——boot 首轮 poll 到达
renderBoard 即回显。同时删除顶层在桥就绪前对选择器的无效赋值（正是置空来源），初始显示
由 HTML 默认选项承载。action 层不碰 DOM 的既有边界保持不变。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

自研理由：无合适库——修复为 View 层两行状态回写，属本项目自有状态同步链路，引入库成本高于自研；未引入开源库，不创建 licenses.md。

## 风险与边界

- `syncReqSortVisibility` 只在 `state.reqSort` 有值时回写，不会把选择器意外清空；boot 前
  renderBoard 不可达（轮询由 boot 启动），无时序空洞。
- 刷新快照协议（REQ-20260910-001）不含排序键，排序记忆仍走 localStorage（REQ-20260908-002），无交叉影响。
