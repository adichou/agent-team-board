# 设计 — REQ-20261207-004 发布模块布局优化

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

改动集中在发布模块前端四文件（`scripts/web/build.js` / `scripts/web/actions/build.mjs` / `scripts/web/style.css` / `scripts/web/i18n.js`），无新增依赖、无后端接口变化（未使用开源库，沿用项目既有 litenvi-node 依赖，按选型规则不建 licenses.md）。

- **左缘竖向导航（SPEC-01）**：`renderView` 用 `nav.bld-rail`（`aria-label="发布模块导航"`）渲染「版本计划 / 分支浏览」两个入口，复用需求模块状态栏同款 `.filter-chip`（竖排规则扩为 `.filter-bar .filter-chip, .bld-rail .filter-chip` 一条选择器）；`data-bld-tab` 属性与 `active` 高亮语义不变，快照恢复口径不变。原顶部水平页签行（`.rel-tabs.bld-tabs`）退场；`.rel-tabs` 样式类由详情五步 / 文档语言 / 文档类型三处页签行的自有类并入同一规则承接，视觉不变。
- **版本页签行（SPEC-02 / 03 / 04 / 07）**：`renderVersionList` 改为 `renderVersionTabsBar`——`.bld-ver-tabs`（`role="tablist"`）内每版本一个 `button.bld-ver-tab[data-ver-id]`（版本名，无名称回退计划号；状态标签；`title` 汇总原卡片元信息），选中页签带 `active` 与 `aria-selected="true"`。默认只渲染前 3 个（`VER_TAB_VISIBLE = 3`，创建倒序）；超过 3 个时行尾 `#bldMoreVers`（title「显示其余 N 个版本计划」），点击 `expandVersions()` 置 `state.versExpanded = true` 一次性渲染全部——展开态只存内存：不进 `snapshot()`（刷新回默认截断），切换项目随 enter 重置，轮询重渲染不回缩。页签数据源 `filteredVersions()` 是 REQ-20261207-002 落地的全量口径，不读搜索词，页签行不随搜索收窄（SPEC-04）。零版本时容器仍在并显示既有空态文案，无页签无「更多」（SPEC-07）。「＋ 新建版本」随页签行右端工具区渲染，仅版本计划内容区与非 git 不可用口径不变。
- **信息与操作迁移（SPEC-05，2026-12-08 创建人修订后口径）**：详情头部元信息行在「计划号 · 版本号 · 更新 · 发布于」后追加「· 阶段 <阶段> · N 个关联单」；「AI 完善 → 编辑 → 删除」三键（容器沿用 `.bld-plan-acts`）放在详情标题栏右侧（详情头部 `header.rel-detail-head` 内、与版本名称 / 元信息行同一栏、靠右对齐），仅「选择条目与提交」步渲染，切到其余四步整组隐藏、切回恢复；删除键（`data-ver-delete`、quiet 弱化、`aria-label="删除 <计划号>"`）随当前选中版本换绑，禁用（已发布只读 / 合并中）与确认弹窗、执行中防重复口径不变；页签行内不渲染任何操作入口。
- **非 git（SPEC-06）**：左缘导航始终渲染、可点击切换；版本计划态内容区为既有引导空态，不渲染页签行、「更多」与「＋ 新建版本」；分支态走 `renderBranchesPane` 自带的「分支浏览与同步需要 git 仓库」提示。
- **i18n**：新增静态键 4 条（发布模块导航 / 版本计划页签 / 更多 / 点击上方版本页签查看详情）、动态插值键 1 条（显示其余 ◇ 个版本计划），中英同步（BUG-20260912-001 机制承接）。

## 实施记录（2026-12-09 第五轮：SPEC-05 创建人修订落地）

创建人在待测试阶段提出三键位置偏低，README SPEC-05 已按创建人意见修订为「三键放详情标题栏右侧、仅『选择条目与提交』步显示」（2026-12-08 修订记录），分析侧同步把 VC-03 改写为 `test_SC_BUILD_VC_03_标题栏三键与切步隐藏`。本轮只改实现、无新增用例，改动集中在两文件：

- `scripts/web/build.js`（renderDetail）：`planActs`（AI 完善 → 编辑 → 删除）从概况步内容区顶部 `planBody` 迁到详情头部 `header.rel-detail-head` 内，标题栏改为左右两栏——左栏新容器 `.bld-detail-head-main`（版本名称 + 元信息行，占满剩余宽度），右侧为操作行；仅 `state.step === 'plan'`（选择条目与提交步）渲染，切到其余四步整组隐藏、切回恢复。删除键属性、quiet 弱化样式、aria-label、禁用口径（已发布只读 / 合并中）、确认弹窗与执行中防重复均不变；编辑表单打开时「编辑」键让位、「AI 完善」「删除」保留原位口径不变。三键的点击绑定按 `view.querySelectorAll` 渲染后循环挂接，与 DOM 位置无关，迁移不改绑定代码。
- `scripts/web/style.css`：`.rel-detail-head` 改 flex 左右两栏（左栏 `flex: 1` 可换行、操作行 `flex: none` 靠右贴齐且行内不换行，窄屏整组随容器 `flex-wrap` 折到左栏下方）；`.bld-plan-acts` 去掉底部外边距与行内换行（现在只在标题栏内使用）。

验证（证据落盘 `agent-team-board/runtime/dispatch/runs/run-20261209-872/`）：修复前 VC-03 红在「详情标题栏应恰三键 0 !== 3」（`red-baseline-vc03-before-fix.log`，用还原实现复跑取证）；修复后 `build-ver-card.test.mjs` 8 例、`build-layout-req-20261207-004.test.mjs` 8 例全绿（`green-build-ver-card.log` / `green-build-layout.log`）；直接引用操作行与详情头的邻近套件 `build-edit`（12 例）+ `build-time`（1 例）、`build-i18n-bug-20261208-001`（10 例）全绿无回归（`green-build-edit-time.log` / `green-build-i18n-bug.log`）；ESLint 对 `build.js` 与两测试文件 0 错误 0 警告（`lint.log`）。`build-edit` / i18n 套件对 `.bld-plan-acts` 的断言均为类选择器 + 行为属性定位，与位置无关，迁移后原样成立。

## 风险与边界

- 布局只动发布模块渲染树与样式；「分支浏览」内部、详情五步流程与各步功能、快照字段（tab / selVerId / logBranch / step）均不变，由既有用例承接（见 test-cases.md「护栏与既有用例核查」）。
- REQ-20261207-002 套件的 SP-05（`.rel-card` 恰 3 张）在本布局下失效——卡片被页签行取代，按 002 条目自身流程修订，本单不跨单改其用例（test-cases.md 第二轮修订记录「另记」）。
- 纯视觉细节（竖排文字形态、间距、配色深浅）经 `ui-demo.html` 演示与人工核对；黑盒用例只锚定结构（容器、竖排坐标）与交互。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
