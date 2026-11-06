# 设计 — REQ-20261107-002 需求模块的条目详情页面的各个页签移动到标题上方

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

条目详情抽屉（`#drawer`，`scripts/web/index.html`）头部自上而下为：`.drawer-head`（`.card-top` 单号行 + `<h2>` 标题）→ `.tabs.drawer-tabs` 页签行 → `.drawer-body` 内容区。页签是详情页最高频切换入口，却独占一行排在标题之下，标题换行或窄屏时切换路径被拉长。本单把页签行收进单号行（条目编号右方），页签集合、顺序、条件显隐、切换交互与页签记忆全部不变。

## 方案

**改动面（渲染点唯一：`renderDrawer()`）**

1. `scripts/web/app.js` `renderDrawer()`：仅调整模板顺序——`<nav class="tabs drawer-tabs" role="tablist" aria-label="详情分页">` 整块移入 `.card-top`，落点为「条目编号 → 页签行 → 测试标记 → 关闭按钮」（对齐条目 README 目标态线框与 ui-demo.html）；页签按钮的生成逻辑（固定 info、`drawerDocTabs(it)` 序列、讨论页签 `HIDDEN_VIEWS` 显隐）逐字保留，不含任何行为分支变化。
2. `scripts/web/style.css`：`.drawer-tabs` 通用规则保留（同类结构的讨论详情抽屉 `oncall.js #ocDetail` 页签独立一行仍在用）；新增 `#drawer .card-top .drawer-tabs` 作用域规则——`flex: 1 1 auto; min-width: 0`（伸展填充编号右方空间、允许收缩由内部 `flex-wrap` 接管换行）、`margin/padding: 0`、去自带底边线；新增 `#drawer .card-top .icon-btn { margin-left: auto }` 保关闭按钮最右可达。头部与内容区的分隔线由 `.drawer-head` 原有底边线承担，落点不变。

**布局细节取值（README 待确认项）**

- 页签与编号间距：沿用 `.card-top` 现有 `gap: 6px`，与单号行内既有元素节奏一致；
- 换行：页签行 `min-width: 0` + 内部 `flex-wrap: wrap`，过多页签在单号行内换行，无横向滚动；`.card-top` 本身 `flex-wrap: wrap`（L1610 通用规则）兜底极窄容器；
- 垂直对齐：`.card-top` `align-items: center`，页签与编号、测试标记同行居中对齐；页签换行后整行随内容增高，标题 `h2` 位置仍在单号行之下（`margin-top: 6px` 不变）；
- 分隔线：仅保留 `.drawer-head` 底边线（原页签行自带的底边线在 `#drawer` 作用域内去除），分隔线落点与现状一致（头部块与内容区之间）。

**作用域边界**

- `#drawer` 专属选择器收敛：讨论详情抽屉（`oncall.js renderDetail()` 渲染进 `#ocDetail`，页签独立一行）与任务面板头部（`.batch-drawer .drawer-head`）共用 `.drawer-head` / `.drawer-tabs` 通用样式，不受 `#drawer` 前缀规则影响；
- 不含：讨论抽屉与发布/构建模块版本详情页签的同类调整（README 范围边界）。

**开源选型（REQ-20260909-015）**

无新增运行时依赖：本单为纯模板顺序与样式作用域调整，自研理由——页面布局属产品自有 UI 结构，无成熟开源库可复用；测试侧 `istanbul-lib-instrument` 为既有 devDependency（套件内自证口径沿用 REQ-20261021-011），不新增 licenses.md。

## 风险与边界

- 回归风险集中在共用样式：已用页面用例锁定任务面板头部内边距（12px）与结构不变（SC-REQ-TABSROW-05），窄屏换行与关闭可达（SC-REQ-TABSROW-04），页签序列与交互（SC-REQ-TABSROW-02/03），可达性（SC-REQ-TABSROW-06）；
- 键盘焦点顺序变为「编号复制按钮 → 页签 → 关闭按钮 → 标题 → 内容」（原页签行在头部之后），符合 README 验收「单号行：编号 → 页签 → 标题 → 内容」的合理顺序；
- `renderDrawer` 为修改函数：按 REQ-20261021-011 套件内自证口径，用 istanbul 插桩 `scripts/web/app.js` 于真实页面执行并断言该函数（含嵌套回调）分支覆盖 100% 与源码 SHA-256 一致（SC-REQ-TABSROW-07）。
