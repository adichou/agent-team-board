# 设计 — REQ-20261212-002 任务模块布局按照需求、发布模块的布局优化

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

任务模块（顶栏「任务」页签，`#runsView` + `#batchDrawer`）目前整块装在 `max-width: 980px` 的居中窄面板里，五个子模块入口（AI 分析 / AI 开发 / AI 总结 / AI 翻译 / 定时任务）横排在面板顶部头部行 `.drawer-head` 内，与「去新建 Zcode / Codex 会话」链接挤同一行。需求模块（左缘档位栏 `#filterBar`）与发布模块（左缘导航 `.bld-rail`，REQ-20261207-004）已统一为「左缘竖向导航 + 右侧全宽内容」，任务模块布局尺度与导航形态和两者不一致。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为布局壳调整（HTML 结构 + CSS），无合适开源库可替代，不引入依赖、无 licenses.md。

只动两处，不改任何面板数据链路与业务行为（SPEC-04 护栏面）：

### 1. `scripts/web/app.js` — `f_renderBatchDrawer` 面板结构重排

- 原结构：`header.drawer-head`（`nav.tabs.batch-modes` 横排页签 + `div.ws-entry` 会话链接）+ `div.drawer-body`（待人工确认区 → 定时任务横幅 → 子面板）。
- 新结构（两列）：
  - 左缘竖栏 `nav.tabs.batch-modes.batch-rail`（`aria-label="任务模块导航"`）：五个入口按钮原样迁入，`data-bmode` 属性、`.tab` 类名与文字不变——页签点击绑定（`f_bindBatchDrawer` 遍历 `[data-bmode]`）、面板打开等待（`f_openTask` 等 `.batch-modes`）、页签枚举断言（`#batchDrawer .batch-modes .tab`）等契约选择器全部保住；当前模式 `active` 高亮逻辑不变（`codex` 存量深链模式五入口均无 `active`，左缘无高亮项，点击任一入口即切走）。
  - 右侧内容列 `div.drawer-body`（结构顺序不变）：待人工确认区 → 定时任务横幅 → 新增 `.batch-tools` 右对齐工具行（内含原 `div.ws-entry` 会话链接组，SPEC-03 随迁）→ 当前子面板。
- `.drawer-head` 头部行不再渲染（SPEC-01）；`f_syncCronBanner` 的「横幅插在 drawer-body 首子节点（待人工确认区）之后」假设在新结构下仍成立，横幅保持在工具行之前。
- 切换语义、快照恢复（`state.batch.mode`）、宿主探测重渲染（`refreshWorkspaceApps`）等数据链路零改动。

### 2. `scripts/web/style.css` — 任务模块段布局规则

- `.batch-drawer`：删除 `max-width: 980px` 与 `margin: 0 auto`（SPEC-02），`flex-direction` 由 `column` 改 `row`；背景 / 边框 / 阴影卡片视觉不变。
- 新增 `.batch-rail`：宽 64px、内边距 `14px 10px`（对齐需求模块筛选栏），flex 纵排、入口间距 8px、`margin: 0`（取代原 `.batch-modes { margin-top: 0 }`）；`.batch-rail .tab` 复用 `.filter-bar .filter-chip` 的竖排写法（`writing-mode: vertical-rl; text-orientation: mixed; min-height: 76px`），圆角 10px、字号 12.5px，选中态沿用 chips 主题（`--viewrail-accent` 高亮 + 浅底），形态对齐需求 / 发布模块左缘导航。
- 新增 `.batch-drawer .drawer-body { flex: 1; min-width: 0 }`（内容列占满剩余宽度）与 `.batch-tools { justify-content: flex-end }`（工具行右对齐）；`.ws-entry` 链接组样式原样保留。
- 删除两条失效的 `.batch-drawer .drawer-head` 作用域规则；通用 `.drawer-head` 规则保留（需求详情抽屉 `#drawer` 仍在用）。
- 窄屏（≤720px）媒体查询：`max-width: none` 已随上限取消而多余，仅保留 `border: none` 贴边口径（SPEC-05）；左缘导航不隐藏，窄屏保留。

### 3. `scripts/web/i18n.js` — 新 aria-label 词条

- 新增 `'任务模块导航': 'Task module navigation'`（静态精确词条，口径对齐 REQ-20261207-004 的「发布模块导航」）；动态渲染的 aria-label 经既有 MutationObserver（`f_translateTree`）自动翻译，中英文同步。

## 风险与边界

- 契约选择器（`.batch-modes`、`.tab`、`[data-bmode]`、`.ws-entry`）全部保留，既有任务页用例的等待与枚举断言不受影响（逐条核查见 test-cases.md「用例影响与既有用例核查」表）；`innerHTML` 顺序断言（batch-modes < ws-entry < batch-create）在新结构下仍成立。
- `f_syncCronBanner` 横幅就地同步依赖 drawer-body 首子节点为待人工确认区，新结构保持该顺序。
- 纯视觉细节（竖排字形、间距、深浅色）随 `ui-demo.html` 人工核对，黑盒用例只锚定结构与几何。
