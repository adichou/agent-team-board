# 设计 — BUG-20261102-002 构建页子页签切换未写浏览快照，刷新不回离开前子页签

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260913-001（经 `atb list` 核验真实存在，状态 done）
- 凭据：`git log -S "data-bld-tab" -- scripts/web/build.js` 唯一命中 `4b7d8a2 feat: 添加一个构建模块，支持版本管理。模块位置 REQ-20260913-001`。该单引入构建模块与子页签点击绑定（`bindCommon` 内 `data-bld-tab` 点击仅调 `setTab`），同时引入的浏览快照链路（`board.mjs buildViewSnapshot` 采集 `ATBBuild.snapshot()`、`app.js` 监听 `atb:build-state` 落盘）在版本列表点击等挂点有派发、子页签切换漏接——自始缺失，非后续回归。

## 根因分析

浏览快照是「事件驱动」的单一写者链路：

1. 各交互挂点派发模块浏览态事件（构建模块为 `atb:build-state`）；
2. `app.js` 统一监听（`window.addEventListener('atb:build-state', () => window.ATBActions.board.saveViewSnapshot({ state }))`，app.js:4269）；
3. `board.mjs saveViewSnapshot → buildViewSnapshot` 采集 `window.ATBBuild?.snapshot?.()`（含 `tab` 字段）落 sessionStorage。

构建页子页签点击（`build.js bindCommon`：`el.addEventListener('click', () => setTab(el.dataset.bldTab))`）只改 `state.tab` + render，不派发 `atb:build-state`；`actions/build.mjs setTab` 也只设状态不通知。于是 `snapshot.tab` 仅在其它动作（如点选版本卡片、enter 完成重发）偶发触发时才被顺带采集，用户切到「分支浏览」后整页刷新回到默认「版本计划」。

对照同构模块：`actions/marketing.mjs setTab` 尾部调用注入的 `notifyState()`（View 层 `marketing.js` 定义并注入，内部 `window.dispatchEvent?.(new CustomEvent('atb:marketing-state'))`），页签切换即时落快照——构建模块缺失同口径接线。

## 方案

对照 marketing 模式的既有分层（action 层不直接依赖 window，通知经 View 注入回调）：

1. `scripts/web/build.js`：`buildActions()` 工厂注入对象新增 `notifyState: (...args) => notify(...args)`（惰性转发到既有 `notify`——IIFE 尾部 `const notify = () => window.dispatchEvent?.(new CustomEvent('atb:build-state'))`，注入字面量求值早于 `notify` 声明，箭头体调用时求值规避 TDZ；`ATBBuild` 对外早已导出 `notifyState: notify`）。
2. `scripts/web/actions/build.mjs` `setTab` 尾部新增 `components.notifyState?.()`：子页签切换（合法值与归一回落值 alike）统一即时派发浏览态事件，经 app.js 既有监听落快照；View 未注入时静默跳过（与 marketing 缺省口径一致，不影响测试环境直调）。

视图点击 `bindCommon` 与 `atb:build-state` 派发模式均不改动：`setTab` 是子页签切换的单一动作出口（视图点击与程序化 `ATBBuild.setTab` 接缝同享），在出口接线让两条路径一致落快照，也把修改收敛到一个小函数便于套件内覆盖率自证。

刷新恢复链路本身（快照含 `build.tab` → 重进落回该子页签）无缺陷，已由黑盒 SC-BUILD-FLOW-12（直写快照路径）覆盖；本单补「点击 → 即时落快照」一环。

**开源选型（REQ-20260909-015）**：无新增依赖——修复为既有事件/回调机制的接线补全，无合适库可替代自家的浏览快照协议（自研理由：复用本仓库既有 saveViewSnapshot/atb:build-state 链路，引入外部库反而破坏单一写者口径）；不创建 licenses.md。

## 风险与边界

- 快照载荷不变（`snapshot()` 既有字段），仅补落盘时机；`setTab` 非法参数归一后同样落快照（归一态也是真实浏览态）。
- `notifyState` 缺省（旧 View / 测试环境）静默跳过，不破坏既有直调用例（req-main-branch-fallback-20260916-005.test.mjs 等使用默认注入）。
- 派发时机在 `render()` 之后：快照采集读到的 `state.tab` 已是最新值。
- enter 完成后的重发（build.js:260）与 setTab 派发为同质幂等写（saveViewSnapshot 读当前态整体覆盖），不产生脏读。
- 测试：新增 `scripts/tests/bug-20261102-002.test.mjs`（vm 片段矩阵 + 覆盖率套件内自证，模式对齐 bug-20261102-001.test.mjs）；黑盒 `scripts/tests/blackbox/build/build-workflows.test.mjs` 存在上批次未提交工作区改动（REQ-20261031-004 遗留差异），本单不改该文件，真实点击路径以本地临时脚本端到端验证（过程证据不入库）。
