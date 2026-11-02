# BUG-20261102-002 构建页子页签切换未写浏览快照，刷新不回离开前子页签

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-01T23:15:00.741Z

## 现象

build.js 的 data-bld-tab 点击仅调 setTab（scripts/web/actions/build.mjs setTab 只设 state.tab+render），build.js 全文件无 saveViewSnapshot 接线；而 board.mjs buildViewSnapshot 注释口径为「各交互挂点（切模块/筛选/抽屉/页签…）经 app.js saveViewSnapshot 即时采集落盘」。结果：用户切到「分支浏览」后整页刷新回默认「版本计划」页签（snapshot.tab 字段仅在其它模块动作偶发触发时才被顺带采集）。复现：打开发布页→点「分支浏览」→Cmd+R→回到版本计划。期望：子页签切换即时落快照，刷新恢复离开前子页签（与其它模块页签行为一致）。发现于 REQ-20261031-004 SC-BUILD-FLOW-12 真实点击路径复跑。

## 复现步骤

1. 打开发布页（构建模块，默认「版本计划」子页签）；
2. 点击「分支浏览」子页签（页面已切到分支浏览）；
3. 整页刷新（Cmd+R）；
4. 实际：回到默认「版本计划」子页签（期望之外）；浏览快照 sessionStorage 中 `build.tab` 在步骤 2 后未更新。

## 期望行为

- 子页签切换即时落浏览快照（与其它模块页签行为一致，口径同 board.mjs buildViewSnapshot 注释）；
- 整页刷新后恢复离开前的子页签（如「分支浏览」），不回落默认「版本计划」；
- 快照恢复链路本身（快照含 `build.tab` → 重进落回）无缺陷（黑盒 SC-BUILD-FLOW-12 已覆盖），本单补「点击 → 即时落快照」一环。
