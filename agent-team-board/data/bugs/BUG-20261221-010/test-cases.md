# 用例 — BUG-20261221-010 发布模块的左侧的版本计划竖形页签删除

## 用例统计

- 总数：5 例，全部为本单新行为的红灯用例（导航移除实现前有效红灯；引用解析、lint 与红灯由 `refine done` 核验，红灯点见下方「当前结果」）。
- 按预期行为分布（EXPECT 编号见条目 README「期望行为」）：
  - EXPECT-01（导航整链路移除）：SC-1（git 项目常规进入）、SC-4（非 git 空态）、SC-5（退役口径复核：无任何页签按钮且不发分支浏览请求），共 3 例。
  - EXPECT-02（版本计划内容照常呈现）：SC-1 承接（同例断言版本页签行与详情可见），共 1 例。
  - EXPECT-03（版本计划操作不受影响）：SC-2，共 1 例。
  - EXPECT-04（旧浏览快照兼容口径保持）：SC-3，共 1 例。
- 测试文件与方法（分区 ui/build 与 ui/project，真实入口为顶栏「发布」进入模块与 view=build 深链；helper 链 `i_openBoard` 沿真实调用装配 litenvi lite 链）：
  - `scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs`（本单新增）
    - SC-1 → `testBuildViewShowsNoSideRailAndLandsOnVersionPlans`
    - SC-2 → `testVersionTabsAndStepTabsWorkWithoutSideRail`
    - SC-4 → `testNonGitEmptyStateShowsWithoutSideRail`
  - `scripts/tests/ui/project/project.test.mjs`（本单修订 SC-PROJECT-12）
    - SC-3 → `test_SC_PROJECT_12_构建页签快照恢复与未知模块回落`
  - `scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs`（本单修订 SC-REMOVAL-01）
    - SC-5 → `test_SC_REMOVAL_01_构建模块导航只剩版本计划`
- 当前结果（分析阶段）：五例现红（红灯均为有效断言失败，非装配问题），lint 见下方命令；导航移除实现后应转绿。
  - 红灯点（SC-1 ～ SC-5 相同机制）：「不应再渲染左缘竖向导航容器（.bld-rail）」与「不应有任何 data-bld-tab 页签按钮」——当前实现 `scripts/web/build.js:667` 的 render 仍构造 `.bld-rail` 导航并渲染唯一的「版本计划」页签按钮（`[data-bld-tab="versions"]` count 为 1），正是本 Bug 要求移除的元素。
  - 基线断言（版本页签行 / 详情 / 空态可见、切换可用、不发分支浏览请求）修复前后都应成立，随红灯例一并执行、不单独立例。
- 执行与 lint 命令：
  - `node --test scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs`（当前 3 例全红）
  - `node --test scripts/tests/ui/project/project.test.mjs`（SC-3 现红，同文件其余用例不受本单影响）
  - `node --test scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs`（SC-5 现红，SC-REMOVAL-02/03 不受影响）
  - `npm run lint`（0 错误 0 警告）

### 用例影响与既有用例反查

被改动的入口是发布模块视图渲染（`render` 的导航构造）及导航元素的样式与多语言键。按入口反查全部调用痕迹（检索 `data-bld-tab`、`bld-rail`、`发布模块导航`、`setTab`）的结论与逐条核查表见条目 design.md「用例影响与既有用例反查」：全仓触及导航元素的既有用例仅 SC-3（REQ-20261031-004 的 SC-PROJECT-12）与 SC-5（REQ-20261220-008 的 SC-REMOVAL-01）两例，已随本单修订；其余发布模块用例从版本计划内容面驱动，不经导航元素，零修改保留。开发阶段另有一项配套：`scripts/web/i18n.js` 的「发布模块导航」键随元素退役须中英同步删除（BUG-20260912-001），i18n 相关用例由开发随本单执行，不影响上表断言。

### 场景登记

「发布模块左缘导航」到达用户的通道与关键场景逐条登记（Bug 条目场景无法以 SPEC 编号闭合，对应关系在此留账；编号见 README「场景登记」）：

- SCEN-01 常规进入（EXPECT-01／EXPECT-02）：git 项目顶栏点「发布」→ 无左缘导航 → 直接呈现版本计划内容。（对应：EXPECT-01 EXPECT-02 SC-1 SC-5）
- SCEN-02 模块内操作（EXPECT-03）：切换版本、切换步骤页签 → 行为与导航移除前一致。（对应：EXPECT-03 SC-2）
- SCEN-03 旧快照深链（EXPECT-04）：旧快照 build 子页签值 branches / 未知值 → 回落版本计划内容，不报错不落空。（对应：EXPECT-04 SC-3）
- SCEN-04 非 git 项目空态（EXPECT-01）：空态引导照常，且同样无导航。（对应：EXPECT-01 SC-4）
- SCEN-05 样式与多语言通道：`.bld-rail` 样式规则与「发布模块导航」i18n 键随元素退役。（处置：UC-02）

### 未覆盖范围

- **UC-01 内容区「占满整行宽度」的像素级核验**：布局宽度受视口影响，DOM 断言以「导航节点不存在」为验收事实；占满整行是节点移除后的自然结果，像素效果由条目 ui-demo.html 对照演示交人工核对。（结论：不立宽度断言，SC-1 的导航不存在断言即验收事实。）
- **UC-02 SCEN-05 样式与多语言退役**：CSS 规则删除与 i18n 键中英同步删除无独立的用户可见新行为，无红灯可立；共用选择器 `.filter-bar .filter-chip` 不得受影响的目检项与 i18n 用例执行由开发随单承接（见 design.md「方案」与「风险与边界」）。（结论：不登记用例，实现配套由 design.md 约束。）
- **UC-03 actions 层回落逻辑**：`setTab` / `TABS` 快照校验与轮询守卫保留不动，无新行为；兼容口径由 SC-3 守护。（结论：不处理。）

## 具体用例

### EXPECT-01 导航整链路移除（含 EXPECT-02 版本计划内容照常呈现）

##### SC-1 git项目进入发布模块无左缘导航且直接落在版本计划内容

- 对应预期行为：EXPECT-01（无 `.bld-rail` 导航容器、无任何 `data-bld-tab` 页签按钮）＋ EXPECT-02（模块直接落在版本计划内容）。
- 前置数据：git 项目（i_openBoard 缺省种子）+ 预置一个版本计划（`runtime/builds/versions/BLD-20261211-001/version.json`，供详情渲染）。
- 真实入口操作：顶栏点「发布」进入发布模块，等模块渲染完成。
- 明确预期与独立观测：
  1. 版本页签行照常可见（基线；红灯例内的保持断言）；
  2. 刷新自动选中首个版本，详情标题呈现「BLD-20261211-001」（基线）；
  3. `#buildView .bld-rail` 元素数为 0（红灯点：当前实得 1——render 仍渲染左缘导航）；
  4. `#buildView [data-bld-tab]` 元素数为 0（红灯点：当前实得 1——「版本计划」页签按钮仍在）。
- 环境边界：浏览器黑盒走真实页面与生产前后端，无需额外打桩；导航存在性是纯 DOM 观测，无环境依赖。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs",
  "method": "testBuildViewShowsNoSideRailAndLandsOnVersionPlans"
}
```

##### SC-4 非git项目空态照常且无左缘导航

- 对应预期行为：EXPECT-01（空态分支同样不渲染导航——步骤一影响通道核对：rail 在 `isRepo` 判定之外渲染，空态路径是独立通道）。
- 前置数据：未初始化 git 的项目（i_openBoard `git: false`）。
- 真实入口操作：顶栏点「发布」进入发布模块。
- 明确预期与独立观测：
  1. 空态引导照常显示且文案保持「当前项目不是 git 仓库」（基线）；
  2. `#buildView .bld-rail` 元素数为 0（红灯点：当前实得 1）；
  3. `#buildView [data-bld-tab]` 元素数为 0（红灯点：当前实得 1）。
- 环境边界：同 SC-1，纯 DOM 观测。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs",
  "method": "testNonGitEmptyStateShowsWithoutSideRail"
}
```

##### SC-5 构建模块导航整链移除且不发分支浏览请求

- 对应预期行为：EXPECT-01；并复核 REQ-20261220-008 的退役口径在新形态下保持（无 branches 页签、停留版本计划不发分支浏览请求）。
- 前置数据：git 项目（i_openBoard 缺省种子，无版本计划——验证空版本列表形态）。
- 真实入口操作：顶栏点「发布」进入发布模块。
- 明确预期与独立观测：
  1. 版本页签行照常可见（基线；空列表显示「暂无版本计划」引导）；
  2. `#buildView .bld-rail` 元素数为 0（红灯点：当前实得 1）；
  3. `[data-bld-tab="branches"]` 元素数为 0（退役口径保留，修复前后都成立）；
  4. `[data-bld-tab="versions"]` 元素数为 0（红灯点：当前实得 1）；
  5. 不发 `/api/build/branches` 与 `/api/build/branch-log` 请求（退役口径保留，经服务端请求账本独立观测）。
- 环境边界：经 fixture.environment.http.request 同源的请求账本观测（REQ-20261220-008 原口径），浏览器黑盒不打桩。

```code-ref-js
{
  "path": "scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs",
  "method": "test_SC_REMOVAL_01_构建模块导航只剩版本计划"
}
```

### EXPECT-03 版本计划操作不受影响

##### SC-2 移除导航后版本页签与步骤页签操作不受影响

- 对应预期行为：EXPECT-03（导航移除只删视图入口，版本切换与步骤切换的既有操作不变）。
- 前置数据：git 项目 + 预置两个版本计划（BLD-20261211-001 · 2.0.2、BLD-20261205-003 · 2.0.1）。
- 真实入口操作：顶栏点「发布」进入模块；点第二个版本页签；再点「需求和 Bug」步骤页签。
- 明确预期与独立观测：
  1. 两个版本页签齐全（基线；导航容器与内容同一帧渲染，先等页签可见再计数，红灯断言时机才稳定——续跑修订：原版点击后立即计数，加载态采样把断言碰成绿灯，`refine done` 拒绝后调整断言顺序）；
  2. `#buildView .bld-rail` 元素数为 0（红灯点：当前实得 1）；
  3. 点选后第二个版本页签呈选中态、详情标题随所选版本变为「BLD-20261205-003」（既有行为保持）；
  4. 「需求和 Bug」步骤页签呈选中态、需求清单面板可见（既有行为保持）。
- 环境边界：同 SC-1；版本切换经 actions 层 render（含按版本数据装配），操作面从真实控件点击触发。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs",
  "method": "testVersionTabsAndStepTabsWorkWithoutSideRail"
}
```

### EXPECT-04 旧浏览快照兼容口径保持

##### SC-3 旧快照branches页签值回落版本计划内容

- 对应预期行为：EXPECT-04（旧快照遗留 build 子页签值不报错不落空，回落逻辑保留在 actions 层、仅导航视图移除）。
- 前置数据：git 项目；浏览快照 `atb.viewstate:/mock/project` 写入 `{ view: 'build', build: { tab: 'branches' } }`。
- 真实入口操作：带 `view=build` 深链重进；再带 `view=zzz` 深链重进。
- 明确预期与独立观测：
  1. 构建视图可见，版本页签行照常呈现（回落证据：呈现版本计划内容而非空白或报错）；
  2. `#buildView [data-bld-tab]` 元素数为 0（红灯点：当前实得 1——回落落到 versions 页签 active 的旧视图形态）；
  3. 未知模块参数被忽略、沿用快照模块（既有行为保持）。
- 环境边界：快照经 sessionStorage 真实写入页面，深链经 page.goto 真实进入；本例修订自 REQ-20261031-004 的 SC-PROJECT-12（方法名保持不变，源条目引用可解析）。

```code-ref-js
{
  "path": "scripts/tests/ui/project/project.test.mjs",
  "method": "test_SC_PROJECT_12_构建页签快照恢复与未知模块回落"
}
```
