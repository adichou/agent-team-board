# 设计 — BUG-20261219-008 版本计划的“基本信息”等页签需要往左靠齐，标题的状态标签删除

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261218-016（版本计划标题栏收进：四个页签随标题栏同排显示、元信息行撤除；该单引入了当前标题栏布局，页签右漂与标题状态徽标两处问题均随其布局而来。编号已在本工作区 `agent-team-board/data/requirements/REQ-20261218-016` 核验存在。）

## 根因分析

标题栏由 `scripts/web/build.js` 的 `renderDetail(v)` 渲染（`scripts/web/style.css` 3206–3209 行配套样式）：

1. **页签右漂**：`.rel-detail-head` 是 flex 行，`.bld-detail-head-main`（标题块）声明了 `flex: 1 1 auto`，把剩余宽度全部吃掉，`renderStepNav()` 生成的 `.bld-step-nav` 页签被推到行最右端——宽屏下标题与页签之间出现约 600px 空白。REQ-20261218-016 当时用 `h3 { width: fit-content }` 只保证了 h3 自身收窄，没让标题块让出剩余空间。
2. **标题状态徽标**：`renderDetail` 的标题行 `<h3>…${statusChipFor(v)}</h3>` 直接拼接了状态徽标；同一状态在基本信息页签正文的「版本计划状态」字段已展示（`renderInfoPane`），标题处属重复渲染，REQ-20261218-016 收进标题栏时未随之去掉。

调用链核对：`statusChipFor` 还有两处使用——版本页签上的状态徽标（`renderVersionTabsBar`）与发布页签正文「当前状态」（`renderReleasePane`），均不在本单范围，不受影响；只删标题这一处。

## 方案

纯界面调整，不改页签交互与状态数据，不引入任何开源依赖（无合适库，改动仅两条声明）：

1. **页签左靠齐**：`.rel-detail-head .bld-detail-head-main` 的 `flex` 由 `1 1 auto` 改为 `0 0 auto`（标题块只占内容宽）；`.bld-plan-acts`（删除按钮）补 `margin-left: auto`，保持操作键贴右缘。窄屏换行仍由容器 `flex-wrap` 承接。
2. **删标题状态徽标**：`renderDetail` 标题行去掉 `${statusChipFor(v)}` 拼接，h3 只保留「编号 · 版本号」；基本信息正文的「版本计划状态」字段不动。

## 风险与边界

- 影响面仅版本计划详情标题栏一处布局；`.bld-detail-head-main` 类名只在 `.rel-detail-head` 作用域内使用（已核对 style.css），不会波及条目抽屉等其他标题栏。
- 既有回归面：REQ-20261218-016 的用例（`release-header-req-20261218-016.test.mjs` SC-01 断言「页签在标题右侧且同行」）与本单修复方向一致，应保持通过；REQ-20261215-004 / REQ-20261216-016 / BUG-20261218-014 等构建区用例不涉及标题栏布局，预期不受影响。
- 标题文本不再含状态词后，i18n 词条（「计划中 / 已发布」等）在标题处不再命中，但同词条仍被基本信息字段与版本页签使用，无词条废弃，i18n.js 无需改动。
