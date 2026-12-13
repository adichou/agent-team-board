# 测试用例 — REQ-20261212-002 任务模块布局按照需求、发布模块的布局优化

> 本文记录本单的用例、核查过的既有用例和当前红绿结果。用例全部从真实任务页（`#runsView`）黑盒驱动：经 lite 世界装配看板与项目，带 `?view=runs` 进入任务模块，从左缘导航、面板内容与量测几何断言可见结果。布局尚未实现，登记用例为红灯套件，作为开发输入。用例文件与断言写法沿用发布模块同布局改造单 REQ-20261207-004 的登记口径（node assert 红灯 + 就绪标记等待渲染落定）。

## 用例统计

**总用例 5 例，全部是真实行为用例，登记用例整体为红灯（新布局未实现）。** 没有占位用例，没有加载护栏。每例首断言即红灯点（容器缺失或几何不达标，立即失败、无等待超时）；SC-04 的宿主检测到链接可用断言与 SC-05 的窄屏贴边断言为护栏面（行为不变，实现后应为绿）。

| 规格维度 | 正常流程 | 异常流程 | 数量 | 测试文件 |
| --- | --- | --- | --- | --- |
| SPEC-01 左缘竖向导航 | SC-01、SC-02 | — | 2 | `scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs` |
| SPEC-02 内容区全宽 | SC-03 | — | 1 | 同上 |
| SPEC-03 新建会话入口随迁 | SC-04 | — | 1 | 同上 |
| SPEC-04 面板内容与交互不变 | 豁免专用用例：护栏面，面板行为由既有用例承接（见下方「用例影响与既有用例核查」），本单不重复登记 | — | 0 | — |
| SPEC-05 窄屏与既有异常反馈 | — | SC-05 | 1 | 同上 |

跨组说明：SC-02 在验证 SPEC-01 的切换语义时覆盖了刷新快照恢复（口径沿用 SPEC-01 文字，不重复计数）；SC-05 属 SPEC-05 异常流程（窄屏形态），其面板内容照常渲染的断言同时落 SPEC-04 的护栏面，主分组计 SPEC-05。

**当前红绿结果**（2026-12-13 第 1 轮分析登记红灯；同日开发轮实现后复测转绿，均在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261212-002` 实测）：

```bash
node --test scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs
npx eslint scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs --max-warnings 0
```

**开发轮绿结果（实现完成，2026-12-13）**：`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告；本单用例 5 例全部通过（5 pass / 0 fail / 0 skipped）。分析轮点名的受影响既有用例一并实跑复核无回归：`tasks.test.mjs`、`ai-testing-offline-req-20261210-011.test.mjs`、`cron-tab-load-bug-20261212-006.test.mjs`、`batch-commit-retire.test.mjs` 合计 36 例全部通过（36 pass / 0 fail）。

**第 1 轮分析登记红灯记录（实现前，留档）**：5 例全部红灯（`ERR_ASSERTION`，即时代数断言），0 通过 / 0 跳过，全轮约 3.5 秒（红灯为立即断言，无等待超时）。红灯点逐例：
  - SC-01 败于左缘导航栏 `nav.batch-rail` 数量 0 !== 1（新布局容器缺失）；
  - SC-02 败于同一容器缺失（0 !== 1，其后的点击切换与快照断言未执行到）；
  - SC-03 败于面板宽度占比 980px / 1440px = 0.68 < 0.85（现 `.batch-drawer` `max-width: 980px` 居中上限，断言消息如实记录实得比例）；
  - SC-04 败于 `.drawer-head .ws-entry` 数量 1 !== 0（现会话入口恰在被移除的头部行内）；
  - SC-05 败于窄屏左缘导航栏 0 !== 1（同 SC-01 容器缺失）。
- ESLint 0 错误 0 警告（`--max-warnings 0`）。
- 首轮运行曾报 `npm 依赖未准备：cron-parser`（工作区未装依赖，属装配问题、不算有效红灯）：在条目工作区执行 `npm ci` 后复测得到上述真实红灯；`git status` 确认依赖安装未改 package.json / package-lock.json。

### 测试入口分区与 helper 链（UI 分区，入口 `atb serve`）

- 本单测试文件放 `scripts/tests/ui/tasks/`，与既有任务页用例同目录；UI 分区入口为 `atb serve` 启动的看板服务（eslint.config.mjs `uiTest.startup`），用例经 lite 骨架装配同一世界（spawn `atb serve` + 内存卷 + 共享浏览器）。
- 实际调用的 helper 链：用例 → `i_openDevelop` / `i_openRefine`（`scripts/tests/lib/batch-util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）→ litenvi lite 四门面 + 虚拟 git。`i_openDevelop` / `i_openRefine` 经浏览快照与 `?view=runs` 直达任务模块对应子面板，面板数据走真实接口；几何断言用 `locator.boundingBox()` 与 `evaluateAll` 逐元素读取（浏览器回调只用元素自身方法，不取 `document`，无需补登记全局）。
- litenvi 复用项目已有依赖（`litenvi-node` 1.1.0），本单无新增依赖、无能力缺口。

### 用例影响与既有用例核查

规格影响既有用例的关键点：新布局移除面板顶部头部行 `.drawer-head`、把五个子模块入口迁到左缘竖栏。为不让「契约选择器」失效扩大既有用例修订面，SPEC-01 明确左缘导航沿用现有 `tabs batch-modes` 导航栏类名与入口 `.tab` 类名、`data-bmode` 属性与文字不变——以下既有用例与 helper 的既有断言/等待在其自身口径下保持成立，不需要修订：

| 既有用例 / helper | 实际文件/方法或位置 | 对应行为变化 | 受影响面 | 结论与依据 |
| --- | --- | --- | --- | --- |
| 面板打开等待 `.batch-modes` | `scripts/tests/lib/batch-util.mjs` / `f_openTask`（i_openDevelop / i_openRefine 共用） | 页签行迁左缘竖栏 | 等待 `.batch-modes` 出现 | 不修订：左缘导航沿用 `.batch-modes` 类名（SPEC-01），等待目标从旧页签行变为左缘导航，语义不变 |
| 页签枚举与切换断言 | `scripts/tests/ui/tasks/ai-testing-offline-req-20261210-011.test.mjs`、`scripts/tests/ui/batch/batch-commit-retire.test.mjs`（`#batchDrawer .batch-modes .tab`） | 页签行迁左缘竖栏 | 按类名枚举五入口文字 | 不修订：左缘导航沿用 `.batch-modes` + 入口 `.tab`（SPEC-01），枚举结果不变 |
| 一级页签独立保留断言 | `scripts/tests/ui/tasks/tasks.test.mjs`（`#batchDrawer nav.tabs.batch-modes`） | 页签行迁左缘竖栏 | `nav.tabs.batch-modes` 可见性与 `[data-bmode]` 定位 | 不修订：左缘导航沿用 `tabs batch-modes` 类名组合（SPEC-01），二级页签 `[data-task-pane]` 不混入的断言意图不变 |
| 定时任务页签打开与等待 | `scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs`（`#runsView .batch-modes`、`[data-bmode="cron"]`） | 页签行迁左缘竖栏 | 等待与点击选择器 | 不修订：契约选择器全部保留（SPEC-01） |
| 会话入口位置断言 | `scripts/tests/ui/tasks/tasks.test.mjs` SC-TASK-10（innerHTML 顺序 `batch-modes` < `ws-entry` < `batch-create`） | 会话入口从头部行迁内容区顶部 | 顺序断言 | 不修订：SPEC-03 规定入口在内容区首行、位于启动区之前，左缘导航在前——三者的文档顺序关系保持「入口 → 会话链接 → 内容分区」，断言意图（会话链接在一级入口之后、内容之前）仍成立 |
| 其余任务页既有用例（确认区、横幅、二级页签记忆、提示词复制、启动/终止等） | `scripts/tests/ui/tasks/*.test.mjs` | 面板内部结构与数据链路不变（SPEC-04） | 无布局断言 | 不修订 |

未发现任何既有用例断言 `.drawer-head` 容器本身或 `.batch-drawer` 宽度（检索 `drawer-head`、`batch-drawer`、`batch-modes` 全测试目录：`drawer-head` 命中均为需求详情抽屉 `#drawer` 的头部，与任务面板 `#batchDrawer` 无关），头部行移除与取消 980px 上限不会撞既有断言。

### 未覆盖范围

- 左缘导航与内容区卡片的纯视觉细节（间距、配色深浅、竖排字形）由 `ui-demo.html` 演示与人工核对；黑盒断言只锚定结构（容器、竖排坐标关系、宽度占比）与交互。
- 面板内部功能回归（启动、终止、二级页签记忆、提示词复制、定时任务新建编辑、待人工确认区等）由上表所列既有用例承接，本单不重复登记（SPEC-04 豁免）。
- 存量 Codex 深链（`batchMode=codex`）打开时左缘导航无高亮项的形态：深链为无入口的存量保留路径，随开发轮在实现侧核对，不单独登记红灯。
- 新增 aria-label 与既有文案的英文同步由既有 i18n 一致性测试机制承接，不在本单红灯清单。

## 具体用例

### SPEC-01 左缘竖向导航

完整规格文字（与 README「规格」节逐字一致）：左缘竖向导航：任务模块改为「左缘竖向导航 + 右侧内容」两列布局。`#batchDrawer`（`.batch-drawer`）左缘渲染竖向导航栏 `nav.batch-rail`（`aria-label="任务模块导航"`），「AI 分析」「AI 开发」「AI 总结」「AI 翻译」「定时任务」五个入口自上而下竖排，文字竖排直排，形态对齐需求模块左缘档位栏与发布模块左缘导航的 chips（同边框、圆角、选中高亮配色），导航栏宽约 64px。五个入口沿用 `data-bmode="refine|develop|summary|translate|cron"` 属性与原有文字（导航栏沿用现有 `tabs batch-modes` 类名、入口沿用 `.tab` 类名，保住既有页签绑定、面板打开等待与页签枚举断言的契约选择器），点击切换对应子面板，切换语义不变（保存快照 → 重渲染面板 → 按模式刷新数据），当前入口带 `active` 高亮；子模块快照恢复口径不变（刷新后停留在原入口）。原面板顶部的头部行 `.drawer-head`（横排 `.batch-modes` 页签 + `.ws-entry` 链接）不再渲染。存量 Codex 深链（`batchMode=codex`，入口已隐藏、面板保留给存量执行记录深链）打开时内容区照常渲染 Codex 面板，左缘导航无高亮项，点击任一入口即切走。

#### 正常流程

##### SC-01 左缘竖向导航结构与原头部行退场

对应规格：SPEC-01。验证左缘导航栏存在、aria-label 与契约类名/属性/文字沿用、五入口竖排直排（x 对齐、y 递增、窄而高）、导航栏约 64px 宽、原头部行 `.drawer-head` 退场。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs",
  "method": "test_SC_TASK_RAIL_01_左缘竖向导航结构与原头部行退场"
}
```

##### SC-02 左缘导航切换与快照记忆

对应规格：SPEC-01。验证点击入口切换子面板与高亮（AI 开发 → 定时任务 → AI 分析）、刷新后停留在最后入口（快照口径不变）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs",
  "method": "test_SC_TASK_RAIL_02_左缘导航切换与快照记忆"
}
```

### SPEC-02 内容区全宽

完整规格文字（与 README「规格」节逐字一致）：内容区全宽：`.batch-drawer` 取消 `max-width: 980px` 居中上限（`margin: 0 auto` 随之移除），内容区占满任务模块内除左缘导航外的剩余宽度，面板卡片视觉（背景、边框、阴影）保持不变。宽屏下二级页签行、提示词块、执行记录列表、定时任务列表等内容随内容区变宽；各分区内部结构与换行规则不因变宽而改动。

#### 正常流程

##### SC-03 内容区取消居中上限占满剩余宽度

对应规格：SPEC-02。宽屏（1440×1000）视口下断言面板宽度 ≥ 任务模块宽度 85%（当前实现 980px 居中仅 0.68，红灯点）；卡片视觉细节随 ui-demo 人工核对。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs",
  "method": "test_SC_TASK_RAIL_03_内容区取消居中上限占满剩余宽度"
}
```

### SPEC-03 新建会话入口随迁

完整规格文字（与 README「规格」节逐字一致）：新建会话入口随迁：「去新建 Zcode / Codex 会话」链接组（`.ws-entry`）从被移除的头部行迁到内容区顶部——面板正文首行的右对齐工具行，位于任务页「待人工确认」区、定时任务横幅之后、当前子面板内容之前。链接文案、深链地址、宿主检测与「未检测到」禁用态行为不变。

#### 正常流程

##### SC-04 会话入口随迁内容区顶部且行为不变

对应规格：SPEC-03。种子两宿主 app 后断言：会话入口不在被移除的头部行内（红灯点：当前实现恰在其中）；入口在内容区渲染、宿主检测到后 Zcode / Codex 链接深链地址不变（护栏面）；入口位于左缘导航右侧（内容区顶部位置）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs",
  "method": "test_SC_TASK_RAIL_04_会话入口随迁内容区顶部且行为不变"
}
```

### SPEC-04 面板内容与交互不变（护栏面）

完整规格文字（与 README「规格」节逐字一致）：面板内容与交互不变（护栏面）：五个子面板的内部结构与功能全部不变——AI 分析 / AI 开发的启动区、运行面板、二级页签（概况 / 队列 / 提示词 / 记录）与页签记忆，AI 总结 / AI 翻译的状态区，定时任务的新建 / 编辑表单与任务列表，Codex 深链面板，任务页置顶「待人工确认」区与定时任务运行横幅，左下角搜索、轮询刷新等既有行为一律不变。本单只动布局壳，不改任何面板数据链路与业务行为。

本条为护栏面，不设专用 SC 块；登记引用指向 SC-02（其红灯在新布局容器缺失处，红灯点属 SPEC-01 容器；切换后子面板内容照常渲染的断言即本条护栏面）：切换后 AI 开发 / 定时任务 / AI 分析面板内容照常渲染，证明布局迁移不丢面板内容。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs",
  "method": "test_SC_TASK_RAIL_02_左缘导航切换与快照记忆"
}
```

豁免专用用例：护栏面由既有用例承接（清单与依据见「用例影响与既有用例核查」表），本单不重复登记红灯；SC-02 / SC-04 / SC-05 内的面板内容与链接深链断言亦覆盖其中护栏面。

### SPEC-05 窄屏与既有异常反馈（异常流程）

完整规格文字（与 README「规格」节逐字一致）：窄屏与既有异常反馈：窄屏（≤720px）左缘导航保留（与需求、发布模块窄屏保留左栏一致），内容区贴边占满（沿用现窄屏口径：`.batch-drawer` 边框移除、宽度占满）。面板「读取中…」「读取失败：原因（显示上一次结果）」等加载与失败反馈、定时任务读取失败提示等既有异常反馈文案与行为一律不变，仅在新布局下呈现。

#### 异常流程

##### SC-05 窄屏左栏保留且内容贴边

对应规格：SPEC-05。640px 窄视口断言：左缘导航栏与五入口仍可见（红灯点：当前实现无左缘导航）；面板贴边占满（护栏面）；切回 AI 分析后面板内容照常渲染（护栏面）。加载 / 失败反馈文案不变属既有用例承接面，不在本例重复断言。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs",
  "method": "test_SC_TASK_RAIL_05_窄屏左栏保留且内容贴边"
}
```
