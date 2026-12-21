# 设计 — BUG-20261221-010 发布模块的左侧的版本计划竖形页签删除

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261220-008「分支浏览界面去掉，代码删掉。」（经 `atb list` 核验真实存在，状态 merged）

REQ-20261207-004「发布模块布局优化」把发布模块改成「左缘竖向导航（.bld-rail）+ 右侧内容」两列布局，导航当时含「版本计划」「分支浏览」两个页签，有真实切换作用。REQ-20261220-008 退役分支浏览时，按「模块导航只剩『版本计划』」处理了页签值回落（旧快照 branches 回落 versions），但保留了这条只有单个页签的导航本身——单页签导航从此没有可切换目标，成为本 Bug 的界面冗余。

## 根因分析

现象代码链路（工作区 `atb/BUG-20261221-010` 上核对于本单领取时点）：

1. `scripts/web/build.js:46`：`const TABS = [['versions', '版本计划']]` —— REQ-20261220-008 之后模块导航只剩一项。
2. `scripts/web/build.js:667`（render）：`const rail = '<nav class="bld-rail" aria-label="发布模块导航">…'` —— 不论项目是否 git 仓库都渲染这条导航，随 `bld-layout` 插入视图。
3. `scripts/web/build.js:760-762`（bindCommon）：`[data-bld-tab]` 点击绑定 `setTab` —— 导航唯一入口，删导航后此绑定无目标，一并移除。
4. `scripts/web/style.css:3277-3289`：`.bld-layout`（两列 flex）与 `.bld-rail`（宽 64px 竖向列）——导航列的空间占用来源；`.bld-layout` 布局类名与 `.bld-content` 内容列被版本页签行、详情沿用，处理时保留可用部分，只退役 `.bld-rail` 专属规则。
5. `scripts/web/style.css:386`：`.filter-bar .filter-chip, .bld-rail .filter-chip { … }` 共用选择器——移除 `.bld-rail` 半边时不得影响 `.filter-bar` 档位 chips（需求模块状态栏等共用该形态）。
6. `scripts/web/i18n.js:203`：`'发布模块导航': 'Release module navigation'` —— aria-label 多语言键随元素退役，须中英同步删除（BUG-20260912-001 文案双语言纪律），删除后跑 i18n 相关用例确认无键悬空、无键缺失。

调用链反查结论：`setTab` / `TABS` 在 actions 层（`scripts/web/actions/build.mjs`）还承担两件与本 Bug 无关的事——浏览快照恢复时校验 build 子页签值（未知值回落 versions，build.mjs:209 / actions:219-220）与若干「仅版本计划页签时执行」的轮询守卫（actions:230/363/559/683/702）。这些逻辑与导航视图无关，**保留不动**；本单只删视图层的导航渲染、点击绑定、专属样式与多语言键。全仓检索 `bld-rail`、`data-bld-tab`、`发布模块导航` 无其他使用点（除既有测试断言，见下文「用例影响与既有用例反查」），不存在调用链上其他需要同步处理的同类问题。

## 方案

不引入任何开源库（纯删减既有元素，无新能力需求；开源选型三选一口径：本单为纯界面删减，不涉及库引入，不创建 licenses.md）。

视图层（`scripts/web/build.js`）：

1. render 中删除 `rail` 的构造与插入：`bld-layout` 两列结构随之简化为内容单列（保留 `.bld-content` 或等价容器均可，以最小改动为准）。
2. bindCommon 中删除 `[data-bld-tab]` 点击绑定段。
3. `TABS` 常量的去留由开发定：actions 工厂仍用它做快照页签值回落校验，删除视图层引用即可，不强制删除常量。

样式层（`scripts/web/style.css`）：

4. `.bld-rail` 专属规则退役；`.filter-bar .filter-chip, .bld-rail .filter-chip` 共用选择器只移除 `.bld-rail` 半边，保留 `.filter-bar .filter-chip`（需求模块等共用）；`.bld-layout` 若保留则改为单列语义，注释同步更新（REQ-20261207-004 的两列布局说明随本单修正）。

多语言层（`scripts/web/i18n.js`）：

5. 删除静态键 `'发布模块导航'` 及其英文翻译，中英同步；删除后跑 i18n 相关用例确认无键悬空、无键缺失。

不改的部分（护栏口径）：

6. actions 层 `setTab` / `TABS` 快照回落校验、轮询守卫逻辑全部保留——EXPECT-03 / EXPECT-04 由修订后的既有用例守护。
7. 版本页签行（`.bld-ver-tabs`）、版本详情、非 git 空态（`.rel-empty`「当前项目不是 git 仓库」）的渲染与交互不变——由 SC-1 / SC-2 / SC-4 的基线断言守护。

## 风险与边界

- **共用样式误伤**：`.bld-rail .filter-chip` 与 `.filter-bar .filter-chip` 共用一条规则，删半边时动到 `.filter-bar` 会改变需求模块等其他模块的 chips 形态——修订后的 SC-1 / SC-4 落在发布模块内，不覆盖该回归；实现后建议人工在需求模块目检一次 chips 形态（未登记为用例，属目检项）。
- **深链与快照旧值**：旧浏览快照可能存有 branches 或任意历史页签值，actions 层回落逻辑保留即可不报错；SC-3（修订自 REQ-20261031-004 的用例）守护该口径。
- **测试断言双处维护**：REQ-20261220-008 的 `branch-browse-removal-req-20261220-008.test.mjs` 与 REQ-20261031-004 的 `project.test.mjs` 各有一例断言旧导航形态，本单已随分析修订（见下表）；这两个条目均已 merged，无活跃认领基线冲突。两例的方法名保持不变，避免破坏源条目 test-cases.md 里 code-ref-js 引用的方法定位。
- **视觉验收边界**：内容区「占满整行宽度」是布局效果，DOM 断言以「导航节点不存在」为验收事实，像素级宽度不立断言（见 test-cases.md UC-01），对照效果由条目 ui-demo.html 交人工核对。

## 用例影响与既有用例反查

被改动的「入口」是发布模块视图渲染（`render`）与其中的导航元素。按入口反查全部调用痕迹（检索 `data-bld-tab`、`bld-rail`、`发布模块导航`、`setTab`、`[data-view="build"]`），受影响用例清单：

| 用例编号与名称 | 实际文件/方法 | 对应行为变化 | 受影响断言 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-REMOVAL-01 构建模块导航只剩版本计划（REQ-20261220-008 登记，本单 SC-4） | `scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs#test_SC_REMOVAL_01_构建模块导航只剩版本计划` | 导航从「只剩版本计划页签」变为「导航整链移除」 | 「版本计划页签可见且 active」两条断言在导航移除后无元素可查 | 修订：改为断言导航容器与全部页签按钮不存在、模块直接落在版本计划内容（`.bld-ver-tabs` 可见）；「不发分支浏览请求」两条保留。方法名不改，保源条目引用可解析 | `node --test scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` |
| SC-PROJECT-12 构建页签快照恢复与未知模块回落（REQ-20261031-004 登记，本单 SC-3） | `scripts/tests/ui/project/project.test.mjs#test_SC_PROJECT_12_构建页签快照恢复与未知模块回落` | 回落证据从「versions 页签 active」变为「版本计划内容照常呈现」 | 「`[data-bld-tab="versions"]` class 含 active」断言在导航移除后无元素可查 | 修订：改为断言构建视图可见、版本页签行可见、无任何页签按钮；未知模块回落段不变。方法名不改，保源条目引用可解析 | `node --test scripts/tests/ui/project/project.test.mjs` |

不受影响的核查依据：全仓既有测试仅以上两例触及导航元素；其余发布模块用例（`scripts/tests/ui/build/*.test.mjs`）从版本计划内容面（版本页签行、步骤页签、发布运行）驱动，不经 `[data-bld-tab]` / `.bld-rail`，导航移除不影响其选择器与断言；`release-check-auto-accept-req-20261218-013.test.mjs` 等命中「版本计划」文案的用例命中的是版本计划业务文案而非导航 aria-label，不受影响。

## 实施记录（BUG-20261221-010 开发阶段补充）

按「方案」六点执行完毕，改动集中在四个文件（工作区 `atb/BUG-20261221-010`）：

1. `scripts/web/build.js`：render 删除 `rail` 构造与插入，`bld-layout` 内只剩 `.bld-content` 单列（保留两层容器，最小改动）；bindCommon 删除 `[data-bld-tab]` 点击绑定段。`TABS` 常量与注入 actions 工厂的引用保留（快照页签值回落校验仍用它），视图层不再有其他引用。
2. `scripts/web/style.css`：删除 `.bld-rail` 整块规则；`.filter-bar .filter-chip, .bld-rail .filter-chip` 共用选择器只移除 `.bld-rail` 半边（需求模块 chips 形态不受影响）；`.bld-layout` 保留原 flex 声明（单子节点下即单列语义），注释改为单列口径并留退役说明。
3. `scripts/web/i18n.js`：静态键 `'发布模块导航'`（中文键 + 英文值同一行，中英同步）删除；上方 REQ-20261207-004 注释与 `任务模块导航` 处引用旧键的注释同步改为退役说明，避免悬空引用。

验证结果（真实命令与退出码，全部通过）：

- 红灯确认（实现前）：`node --test scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs` 3 例全红（`.bld-rail` count 1 ≠ 0，红灯点与 test-cases.md「当前结果」一致）。
- 跑绿：上文件 3 例全绿；`node --test scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` 3 例全绿；`node --test scripts/tests/ui/project/project.test.mjs` 22 例全绿（含修订后的 SC-3）。
- i18n 配套用例：`node --test scripts/tests/ui/site/site-i18n.test.mjs scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs scripts/tests/ui/setting/i18n-toast.test.mjs` 共 16 例全绿——键删除后无键悬空、无键缺失。
- 静态扫描：`npm run lint`（eslint . --max-warnings 0）0 错误 0 警告。
- 新增界面用例稳定性复核：SC-1/SC-2/SC-4 所在文件单跑循环 10 遍全部通过；与相邻同族文件 `branch-browse-removal-req-20261220-008.test.mjs` 并行各跑一次均通过。

待人工目检项（design「风险与边界」既定）：需求模块档位 chips 形态（共用选择器只删了 `.bld-rail` 半边，目检确认无回归）；修复后发布模块布局对照效果见条目 ui-demo.html。
