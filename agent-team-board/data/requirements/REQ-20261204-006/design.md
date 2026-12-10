# 设计 — REQ-20261204-006 需求抽屉栏按钮布局优化

> 由 Agent 在 /dev 开发前补充，人可随时批注。本单是纯前端布局调整：按钮从列表头工具栏迁入左下角筛选栏纵排，交互逻辑、按钮 id 与文案全部不动。

## 背景

现状（REQ-20261204-006 分析阶段核实的代码事实）：

- 左缘筛选栏 `scripts/web/index.html` 的 `<nav id="filterBar">`：静态结构为 `#filterChips`（档位区，`app.js` 的 `f_renderFilterBar` 只重写这一层）+ `#reqSortToggle`（排序图标，栏底固定）；样式在 `scripts/web/style.css` 的 `.filter-bar` / `.filter-chips` / `.sort-toggle`（flex 纵排、栏宽 64px、`padding: 14px 10px 60px`，栏底 60px 为左下角悬浮搜索图标留位）。
- 列表头工具栏 `#reqCaption`：`#selectOperable` / `#selectNone`（全选 / 全不选图标按钮）+ `#captionActions`（`#selGroup` 内含 `#selCount` 与 `#acceptSelected` / `#planAdd` / `#planReject` / `#planRemove`，以及 `#laneQuickEntry`）。
- 显隐与启停逻辑全部在 `app.js` 的 `f_syncAcceptance`（按 `selectionModel` / `selectionControls` / `laneQuickModel` 三个 action 模型切换 hidden / disabled / 文案），不涉及布局位置。

## 方案

1. **DOM 迁移（`scripts/web/index.html`）**：把 `#selGroup`、`#selectOperable`、`#selectNone`、`#laneQuickEntry` 四个节点原样搬进 `#filterBar`，插在 `#filterChips` 之后、`#reqSortToggle` 之前，顺序即纵排顺序（批量动作组 → 全选 → 全不选 → AI 快捷入口 → 排序）；删除 `#captionActions` 空壳。按钮 id、data 属性、事件绑定（`app.js` 尾部 `f_$$(…).addEventListener` 一段）均不变——绑定按 id 查找，迁容器不失效。
2. **样式（`scripts/web/style.css`）**：新增筛选栏内控件样式——栏内按钮统一 44px 宽、`align-self: center` 与排序图标同轴；「全选 / 全不选」保持内联 SVG 图标、尺寸对齐 `.sort-toggle` 造型；AI 快捷入口与批量按钮沿用档位 chips 的竖排文字形态（`writing-mode: vertical-rl`）与既有语义配色（primary / warn）；间距沿用 `.filter-bar` 的 8px gap。`#reqCaption` 保留 `#reqCount`，多余的工具栏样式可随手清理但不强制。
3. **逻辑不动（`app.js`）**：`f_syncAcceptance` 继续按 id 切换显隐 / 启停 / 文案；`f_renderFilterBar` 只重写 `#filterChips`——迁入按钮是 `#filterBar` 静态子元素，自动刷新不重建（与排序图标同待遇），满足 SPEC-05「刷新后保持」。

**开源选型（REQ-20260909-015）**：本单为纯结构 / 样式调整，无合适开源库可复用（布局迁移不是引入 CSS 框架能解决的场景，引入成本高于自研），不引入新依赖，不创建 licenses.md。

## 风险与边界

- **竖排文字可读性**：64px 栏内批量按钮（「移入计划」等四字）与 AI 入口（「▶ AI 分析」）竖排后单列可读；若实现发现竖排体验不佳，可改小字号横排两行，但必须满足红灯用例的同轴与不越界断言（SC-05），布局形态以用例为准、竖排为建议形态。
- **栏高增长**：勾选态下按钮最多增加 4 颗 + 计数，档位区 `flex: 1 1 auto; min-height: 0; overflow-y: auto` 自动让位滚动；排序按钮 `flex: none` 恒贴栏底。
- **读屏与键盘顺序**：DOM 顺序即视觉纵排顺序，读屏焦点顺序与可见顺序一致；`#laneQuickEntry` 的 `aria-label` 随档切换的逻辑不变。
- **无新增文案 / 接口**：中英文同步零改动；不新增 API；既有批量 / 快捷入口用例（requirements-batch、requirements-tasks）应全量保持绿。
- **回归范围**：`npm test` 全量通过（litenvi 开启时按项目策略跑本单涉及的用例）；本单 5 条红灯用例转绿。

## 后续变化（2026-12-07 退回再分析补充）

本单按上述方案实现并于 2026-12-05 合回 dev 之后，BUG-20261206-001（人工确认、已实现合入）对同一块界面做了二次收敛，**取代了本方案中「文字按钮竖排」的形态，但保留本单的布局归属**：

1. AI 快捷入口（`#laneQuickEntry`）由竖排文字按钮改为图标按钮，语义由 `aria-label` 与 `title` 承载（SPEC-02 的「按档显示正确按钮」落实为按档正确的读屏名称 / 悬浮说明）。
2. 全选 / 全不选与批量动作按钮收进「批量操作」二级菜单：筛选栏内只留图标触发按钮 `#batchMenuToggle`（带勾选数角标），菜单本体 `#batchMenu` 挂 body 层、贴触发按钮上方展开（SPEC-03 / SPEC-04 的规则不变，承载形式从平铺按钮变为菜单项）。
3. 原 SC-01～SC-05 用例文件随该单收口删除，本单用例登记已由 `rail-actions-paths-req-20261204-006.test.mjs`（SC-06～SC-12）承接；README 规格文字已于 2026-12-07 按现行界面改写（详见 README「规格」节口径说明与 test-cases.md 用例统计）。

## 收口记录（2026-12-07 复验收口轮）

本单行为已于 2026-12-05 实现合回 dev，本子（dev-loop-1207g）属退回再分析后的复验收口轮：不改业务源码与测试文件，只复核现行界面下全部登记用例与 lint，并把复核结果留档。

- **用例复跑**：在条目工作区执行 `node --test scripts/tests/ui/requirements/rail-actions-paths-req-20261204-006.test.mjs`，SC-06～SC-12 共 7 例全部通过、0 失败（与 test-cases.md 2026-12-07 复跑记录一致）。
- **lint 复跑**：`npx eslint --max-warnings 0 scripts/tests/ui/requirements/rail-actions-paths-req-20261204-006.test.mjs`，0 错误 0 警告，退出码 0。
- **结论**：现行界面满足 README 五条规格（SPEC-01～SPEC-05）与登记用例的验收口径，无新增缺口，按复验收口上报。
