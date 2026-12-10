# 测试用例 — REQ-20261207-004 发布模块布局优化

> 本文记录本单的用例、核查过的既有用例和当前红绿结果。用例全部从真实发布页（`#buildView`）黑盒驱动：经 lite 世界装配页面与版本种子，从顶栏「发布」按钮进入，用左缘导航、版本页签、搜索框等真实控件操作并断言可见结果。布局尚未实现，登记用例为红灯套件（SC-06 红在其页签侧断言，其面板侧护栏断言随 REQ-20261207-002 合入已为绿），作为开发输入。2026-12-08 第三轮按开发交回意见修订 VC 套件的版本选中口径（SPEC-03 默认 3 个页签下先展开「更多」再选中 / 读隐藏页签），各用例断言与登记引用（path / method）未动，红灯性质复测不变。2026-12-08 第四轮：布局实现已落地（开发停放在本工作区，提交 9ba2d591），按开发交回补 VC 套件首屏渲染落定等待（连跑竞态修订，断言与登记引用未动）；复测两套件连跑 3 轮全绿，本单登记用例随实现落地由红灯登记态转为实测绿（详见文末第四轮修订记录）。

## 用例统计

本轮变更只影响 SC-05-2（VC-03）：在 `scripts/tests/ui/build/build-ver-card.test.mjs` 修订原 `test_SC_BUILD_VC_03_概况操作行三键与切步隐藏`。输入仍为 DRAFT 与五步切换，三个按钮仍验顺序和版本绑定。按 SPEC-05 增加标题栏位置断言，并检查其余四步整组隐藏。运行 `node --test --test-name-pattern=SC-BUILD-VC-03 scripts/tests/ui/build/build-ver-card.test.mjs`，预期红在标题栏按钮为空。

**总用例 13 例，全部是真实行为用例，登记用例整体为红灯（新布局未实现；其中 SC-06 的面板侧护栏断言随 REQ-20261207-002 合入已为绿，红灯在其页签侧断言）。** 没有占位用例，没有加载护栏。另有 3 例既有用例（VC-01 / VC-05 / VC-06）经核查不受本单影响，保持绿灯、不登记在本单名下。

| 规格维度 | 正常流程 | 异常流程 | 数量 | 测试文件 |
| --- | --- | --- | --- | --- |
| SPEC-01 左缘竖向导航 | SC-01、SC-02 | — | 2 | `scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs` |
| SPEC-02 版本计划顶部多页签 | SC-03 | — | 1 | 同上 |
| SPEC-03 默认 3 页签与更多展开 | SC-04、SC-05 | — | 2 | 同上 |
| SPEC-04 模块搜索全局面板、页签行不收窄 | SC-06 | — | 1 | 同上 |
| SPEC-05 信息与操作迁移不丢失 | SC-05-1 ～ SC-05-4 | — | 5 | `scripts/tests/ui/build/build-ver-card.test.mjs`（修订 VC-02 / VC-03 / VC-04 / VC-08，对应 SC-05-1 ～ SC-05-4） |
| SPEC-06 非 git 引导空态 | — | SC-07 | 1 | `scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs` |
| SPEC-07 空列表与引导文案 | SC-08 | — | 1 | 同上（SC-08）与 `build-ver-card.test.mjs`（VC-07） |

跨组说明：VC-07 主分组是 SPEC-05（引导文案与无写入入口），同时验证 SPEC-07 的零版本空态，统计只计一次，计入 SPEC-05 的 5 例。SC-01 与 SC-02 同属 SPEC-01，分别覆盖结构与切换记忆。

**当前红绿结果**（2026-12-07 第 1 轮分析登记；2026-12-08 第二轮修订 SC-06 后复测；2026-12-08 第三轮修订 VC 选中口径后复测，均在条目工作区 `agent-team-board-worktrees/REQ-20261207-004` 实测）：

```bash
node --test scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs
node --test scripts/tests/ui/build/build-ver-card.test.mjs
npx eslint scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs scripts/tests/ui/build/build-ver-card.test.mjs --max-warnings 0
```

- 新文件 8 例全部红灯（`ERR_ASSERTION`，即时代数断言）：SC-01 / SC-02 / SC-07 败于 `#buildView .bld-rail` 数量 0 !== 1；SC-03 / SC-08 败于页签行 0 !== 1；SC-04 / SC-05 败于页签清单 deepEqual（实际 `[]`）；SC-06 败于页签清单 deepEqual（实际 `[]` vs 前 3 个计划号，与 SC-04 同源）——其前面的面板侧护栏断言（面板打开回显「v1」、「版本 5」组、5 条命中行清单）已执行且为绿。都是「新布局容器缺失」断言失败，不是环境或装配错误；红灯断言一律 node assert（`ERR_ASSERTION` 为核验口径，不用 Playwright expect，见 `settings-release-target-bug-20261204-010.test.mjs` 头注同款约定）。
- `build-ver-card.test.mjs` 8 例中 5 红 3 绿：VC-02 败于页签行 0 !== 1；VC-03 败于操作行 2 !== 3 键；VC-04 败于详情操作行删除键 0 !== 1；VC-07 败于引导文案（实际「点击左侧版本查看详情」）；VC-08 败于页签行 0 !== 1。VC-01 / VC-05 / VC-06 保持绿灯——它们断言的行为（五步页签、已发布锁定、编辑草稿共存）本单不变，且所依赖的 `data-bld-tab`、`data-ver-id`、`.rel-detail`、`.bld-plan-acts` 契约在规格中明确保留。
- 两文件 ESLint 0 错误 0 警告；布局套件全轮约 3.7 秒（红灯为即时断言，无等待超时）。
- 第三轮（2026-12-08，修订 VC 选中口径后复测，实测）：两套件红灯点与上方记录逐项一致——布局套件 0 通过 / 8 失败（全部 `ERR_ASSERTION`）；VC 套件 5 红 3 绿，VC-02 红于页签行 0 !== 1、VC-03 红于 2 !== 3、VC-04 红于删除键 0 !== 1、VC-07 红于引导文案、VC-08 红于 MERGED 页签 0 !== 1（展开前置为旧布局下的空操作，未移动红点）；两文件 ESLint 仍 0 错误 0 警告。

### 测试入口分区与 helper 链（UI 分区，入口 `atb serve`）

- 本单测试文件放 `scripts/tests/ui/build/`，与既有发布页用例同目录；UI 分区入口为 `atb serve` 启动的看板服务（eslint.config.mjs `uiTest.startup`），用例经 lite 骨架装配同一世界（spawn `atb serve` + 内存卷 + 共享浏览器）。
- 实际调用的 helper 链：用例 → `i_openBuild`（`scripts/tests/lib/lite-build-util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）→ litenvi lite 四门面（lite-fs / lite-http / lite-server / lite-child_process）+ 虚拟 git。版本种子经 `fs.writeFileSync` 写入 `/mock/project/agent-team-board/runtime/builds/versions/<id>/version.json`，服务端 `listVersions` 按创建倒序返回。
- UI 首跳页面 `/`（lite goto `?project=/mock/project`），随后顶栏「发布」按钮进入 `#buildView`；非 git 世界经 `i_openBuild` 的 `git: false` 装配。litenvi 复用项目已有依赖（`litenvi-node`），本单无新增依赖、无能力缺口。

### 用例影响与既有用例核查

本轮逐个核查了引用发布模块布局选择器或选中入口的全部既有用例（检索 `rel-card`、`rel-list`、`rel-split`、`data-bld-tab`、`data-ver-id`、`bld-tabs` 全测试目录），结论与处置：

| 用例编号与名称 | 实际文件/方法 | 对应行为变化 | 受影响断言 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUILD-VC-02 卡片精简与删除键标题行（REQ-20260921-013 / 016） | `build-ver-card.test.mjs` / `test_SC_BUILD_VC_02_页签精简与删除键详情位` | 版本卡片改顶部页签，卡片不复存在；删除键从卡片标题行迁详情概况操作行（SPEC-02 / SPEC-05） | 原断言按 `.rel-card .t` 结构逐卡找删除键，新布局下无意义 | 改写：页签行无迁出入口与删除键；删除键在 `.bld-plan-acts` 且随选中换绑；已发布禁删提示不变（新增红灯） | `node --test scripts/tests/ui/build/build-ver-card.test.mjs` |
| SC-BUILD-VC-03 概况操作行两键（同上） | 同上 / `test_SC_BUILD_VC_03_概况操作行三键与切步隐藏` | 删除键并入操作行，两键变三键（SPEC-05） | 原断言恰 2 键、顺序 answer→edit | 改写：恰 3 键、顺序 answer→edit→delete，删除键绑定选中版本（红灯） | 同上 |
| SC-BUILD-VC-04 切换版本换绑与弹窗对单（同上） | 同上 / `test_SC_BUILD_VC_04_切换版本换绑与弹窗对单` | 「点非选中卡片标题行删除键」的路径随卡片消失（SPEC-05：删除作用于当前选中版本） | 原断言点 `.rel-card` 内删除键开确认框 | 改写：选中 DRAFT 后点详情操作行删除键，确认框版本号一致（红灯） | 同上 |
| SC-BUILD-VC-07 无版本空态引导（REQ-20260921-013） | 同上 / `test_SC_BUILD_VC_07_无版本空态引导` | 引导文案方向随布局变化（SPEC-02 / SPEC-07） | 「点击左侧版本查看详情」改「点击上方版本页签查看详情」 | 只改预期文案与其注释（红灯）；「暂无版本计划」空态与无 AI 完善入口断言保留 | 同上 |
| SC-BUILD-VC-08 版本号与发布于显示（REQ-20260922-006） | 同上 / `test_SC_BUILD_VC_08_版本号与发布于显示` | 卡片元信息（版本号 / 阶段 / 关联单数 / 发布于）改由页签悬停提示 + 详情头部承载（SPEC-05） | 原断言按 `.rel-card` 文本找版本号与发布于 | 改写：页签 title 汇总元信息；详情头部元信息行含版本号 / 阶段 / N 个关联单 / 发布于；未发布无「发布于」（红灯）；第三轮增展开前置——读 DRAFT 页签 title 前先点 `#bldMoreVers`（DRAFT 在 SPEC-03 默认截断区外，见修订记录第三轮） | 同上 |
| SC-BUILD-VC-01 五步页签名称顺序与外层导航（REQ-20260921-013） | 同上 / `test_SC_BUILD_VC_01_五步页签名称顺序与外层导航` | 选中入口从卡片变页签；`data-bld-tab` 属性保留在左缘导航（SPEC-01） | 仅文件内 `f_selectVersion` helper 的点击选择器 `.rel-card[data-ver-id=…]` 失效 | helper 改点 `[data-ver-id=…]`（对新旧形态都成立）；第三轮再增展开前置——目标页签未渲染时先点 `#bldMoreVers` 再选中（SPEC-03 默认 3 页签口径，见修订记录第三轮）；用例断言不改，保持绿灯（实测绿） | 同上 |
| SC-BUILD-VC-05 已发布锁定 / SC-BUILD-VC-06 编辑草稿共存（REQ-20260921-013 / 016） | 同上 / 两个对应方法 | 锁定与编辑弹窗行为本单不变；选择器全部为行为契约（`data-ver-id`、`.rel-detail`、`.bld-plan-acts`、`#bldEditInfo`） | 无 | 不修改，保持绿灯（实测绿） | 同上 |
| 构建子页签快照 / 恢复 / 分支浏览 / 提交记录（BUG-20261102-002、BUG-20261110-001、REQ-20260914-002、REQ-20260921-002 等） | `build-snapshot.test.mjs`、`build-restore-bug-20261110-001.test.mjs`、`build-branch-hint.test.mjs`、`build-log.test.mjs`、`project.test.mjs` | 「版本计划 / 分支浏览」入口移到左缘导航，但 `data-bld-tab` 属性、`active` 类语义保留（SPEC-01）；分支浏览内部布局不变（护栏） | 全部按 `[data-bld-tab=…]` + `active` 断言，与位置无关 | 不修改（入口移位后仍成立；SPEC-01 的 SC-02 另行断言左缘形态） | `node --test scripts/tests/ui/build/build-snapshot.test.mjs` 等 |
| 其余发布页用例（docs / merge / publish / beta / answer / edit / workflows / time / rich 等） | `scripts/tests/ui/build/*.test.mjs` | 版本选中统一经 `i_selectVersion` / `[data-ver-id]` 点击（行为选择器），详情 DOM（`.rel-detail`、五步、各步控件）不变 | 无布局断言 | 不修改 | `node --test scripts/tests/ui/build/<文件>` |

未发现任何既有用例枚举发布模块页面结构（无 `.bld-tabs` / `.rel-tabs` 断言），页签行与左缘导航的新增容器不会撞既有断言。

**第三轮选中口径复核（2026-12-08，开发交回「VC 套件与 SPEC-03 不自洽」）**：逐文件核查了 `scripts/tests/ui/build/` 与发布页相关的全部既有用例的版本夹具规模与选中入口——除本文件 VC 套件（5 版本夹具）外，其余文件最多 2 个版本（answer / beta / beta-page / edit / snapshot / workflows 等均 ≤2），目标页签全部落在 SPEC-03 默认 3 个页签之内，共享 helper `i_selectVersion`（`scripts/tests/lib/lite-build-util.mjs`）直接点击在旧卡片布局与未来新布局下都成立，不改。VC 套件内 DRAFT（BLD-20260921-001）等在创建倒序前 3 之外，修订动作见修订记录第三轮。002 套件的 SP-05（`.rel-card` 恰 3 张）维持第二轮裁定：待本单布局落地后按 002 条目自身流程修订（002 仍 in-progress，不跨单改其已登记用例）。

### 未覆盖范围

- 页签与导航的纯视觉细节（竖排文字形态、间距、配色深浅）由 `ui-demo.html` 演示与人工核对；黑盒断言只锚定结构（容器、竖排坐标关系）与交互。
- 「更多」展开后轮询重渲染不回缩：属渲染管线行为，未单独断言（人工核对）；展开状态刷新后回默认截断也未单独断言，随开发轮补。
- 搜索反馈与无匹配提示：自 REQ-20261207-002 起由右侧全局搜索结果面板承接（「共 N 条命中」/「未找到匹配结果……」），本单不重复断言（SC-06 内仅作护栏面复核）。
- 新增文案的英文同步（导航栏名、「更多」按钮及提示、引导文案）由既有 i18n 一致性测试机制承接，不在本单红灯清单。

## 具体用例

### SPEC-01 左缘竖向导航

完整规格文字（与 README「规格」节逐字一致）：左缘竖向导航：发布模块内容区左缘新增竖向导航栏（`nav.bld-rail`，`aria-label="发布模块导航"`），「版本计划」「分支浏览」两个入口竖向排列，样式沿用需求模块左缘状态栏的档位 chips（`.filter-chip` 同款边框 / 圆角 / 选中高亮配色）。两个入口保留 `data-bld-tab="versions"|"branches"` 属性与原有文字，点击切换对应内容区，当前入口带 `active` 高亮；子页签快照恢复口径不变（刷新后停留在原入口）。原顶部水平页签行（`.rel-tabs.bld-tabs`）不再渲染。

#### 正常流程

##### SC-01 左缘竖向导航结构与顶部页签退场

对应规格：SPEC-01。验证左缘导航栏存在、两入口竖排贴左缘、原顶部页签行退场。

- 前置数据：lite 世界单版本（BLD-20261207-001）。
- 入口操作：顶栏「发布」进入发布页。
- 预期：`.bld-rail` 恰一且 aria-label 正确；栏内两入口文字与属性沿用；两入口 x 坐标差 ≤2px、y 递增、距 `#buildView` 左缘 <60px；`.bld-tabs` 与 `.rel-tabs` 为 0。
- 红灯（2026-12-07 实测）：`.bld-rail` 数量 0 !== 1（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs",
  "method": "test_SC_BLD_LAYOUT_01_左缘竖向导航结构与顶部页签退场"
}
```

##### SC-02 左缘导航切换与选中记忆

对应规格：SPEC-01。验证点「分支浏览」切换内容区与高亮、刷新后停留、点回恢复页签行。

- 前置数据：lite 世界单版本。
- 入口操作：点左缘「分支浏览」→ 整页刷新 → 点左缘「版本计划」。
- 预期：切换后分支入口 `active`、内容区出现「和远端同步」；刷新后仍停留分支浏览；点回后版本入口 `active` 且页签行恢复可见。
- 红灯（实测）：栏内「分支浏览」入口 0 !== 1（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs",
  "method": "test_SC_BLD_LAYOUT_02_左缘导航切换与选中记忆"
}
```

### SPEC-02 版本计划改顶部多页签

完整规格文字：版本计划改顶部多页签：「版本计划」内容区顶部渲染版本页签行（`role="tablist"`，`aria-label="版本计划页签"`），每个版本计划一个页签（`button[data-ver-id="<计划号>"]`）：页签上显示版本名称（无名称回退计划号）和状态标签（沿用现三态口径：已发布 / 代码已并入 · 文档与翻译未合并 / 计划中 / 合并中 / 已合并 / 失败）；悬停提示汇总原卡片元信息（计划号 · 版本号 · 阶段 · N 个关联单 · 更新时间 · 发布于）。点击页签切换选中：页签高亮（`active` 且 `aria-selected="true"`），页签行下方渲染该版本详情（`.rel-detail`，五步页签与各步功能不变），详情区占满页签行以下整行宽度。「＋ 新建版本」按钮移到页签行右端工具区（仍仅版本计划内容区显示）。默认选中口径不变：进入页面自动选中最新版本；仅零版本时详情区显示引导文案「点击上方版本页签查看详情」。

#### 正常流程

##### SC-03 版本页签行与全宽详情切换

对应规格：SPEC-02。验证页签渲染（名称 + 状态标签）、自动选中最新、点击切换选中与下方全宽详情、五步页签保留。

- 前置数据：lite 世界三版本（-001 draft / -002 failed / -003 merged）。
- 入口操作：进入发布页；点 v1.2（-002）页签。
- 预期：页签行可见、3 个页签、-002 页签含「v1.2」与「失败」标签；-003 页签初始 `active` 且详情显示 -003；点击后 -002 页签 `active` 且 `aria-selected="true"`、-003 退高亮、详情含 -002 且位于页签行下方（detTop ≥ barBottom）、宽度 > 视口 60%；详情含 `[data-step="plan"]`。
- 红灯（实测）：页签行数量 0 !== 1（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs",
  "method": "test_SC_BLD_LAYOUT_03_版本页签行与全宽详情切换"
}
```

##### VC-07 无版本空态引导（修订既有用例，主分组挂 SPEC-05）

对应规格：SPEC-02（引导文案）、SPEC-07（零版本空态）、SPEC-05（无选中版本无写入入口）。

- 前置数据：零版本。
- 入口操作：进入发布页。
- 预期：页面含「暂无版本计划」；详情区显示「点击上方版本页签查看详情」；无 `[data-ver-answer]`。
- 红灯（实测）：详情文案仍为「点击左侧版本查看详情」（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-ver-card.test.mjs",
  "method": "test_SC_BUILD_VC_07_无版本空态引导"
}
```

### SPEC-03 默认 3 个页签与「更多」展开

完整规格文字：默认 3 个页签与「更多」展开：版本页签按现行列表顺序（创建倒序）排列，默认只渲染前 3 个；版本数超过 3 个时页签行尾显示「更多」按钮（`id="bldMoreVers"`，title 提示「显示其余 N 个版本计划」，N 为未展示数量）。点击「更多」后一次性渲染全部剩余页签，按钮随之消失，本次浏览会话内保持展开（轮询重渲染不回缩）；刷新页面后回到默认截断（展开状态不进快照）。版本数不超过 3 个时不显示「更多」按钮。

#### 正常流程

##### SC-04 默认三页签与更多展开

对应规格：SPEC-03。

- 前置数据：五版本（-001 ～ -005，listVersions 创建倒序即 -005 最新）。
- 入口操作：进入发布页；点「更多」。
- 预期：默认页签恰为 [-005, -004, -003]；`#bldMoreVers` 可见且 title「显示其余 2 个版本计划」；点击后 5 个页签齐全、按钮消失。
- 红灯（实测）：页签清单实际为 `[]`，deepEqual 失败（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs",
  "method": "test_SC_BLD_LAYOUT_04_默认三页签与更多展开"
}
```

##### SC-05 少于等于三个版本无更多按钮

对应规格：SPEC-03。

- 前置数据：两版本、三版本各开一轮。
- 入口操作：进入发布页。
- 预期：两版本时页签为 [-002, -001] 且无 `#bldMoreVers`；三版本时 3 个页签齐全且无 `#bldMoreVers`。
- 红灯（实测）：页签清单实际为 `[]`，deepEqual 失败（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs",
  "method": "test_SC_BLD_LAYOUT_05_少于等于三个版本无更多按钮"
}
```

### SPEC-04 模块搜索走全局面板、页签行不收窄

完整规格文字（2026-12-08 第二轮修订，与 README「规格」节逐字一致）：模块搜索走全局面板、页签行不收窄：左下角模块搜索框照常工作，沿用 REQ-20261207-002 落地的全局搜索口径——搜索词（按版本号 / 名称 / 关联单号匹配）命中版本进右侧全局搜索结果面板「版本 N」组呈现，面板的打开 / 命中行 / 无匹配反馈（「未找到匹配结果……」）/ 清词关闭均属 002 既有行为，不在本单断言面内、由其用例承接；版本页签行不随搜索词收窄，始终按本单默认渲染口径（默认前 3 个 +「更多」，展开后全部）；不再有「有搜索词时页签行不截断」「无匹配时页签行显示『没有匹配的版本』」的旧口径；清空搜索后命中源复位、面板关闭，页签行保持默认口径。

#### 正常流程

##### SC-06 模块搜索全局面板且页签行不收窄

对应规格：SPEC-04。

- 前置数据：五版本（名称 v1.1 ～ v1.5）。
- 入口操作：点 `#searchToggle` 展开搜索坞 → `#searchInput` 输入「v1」回车（命中全部 5 个）→ 改输「不存在的版本」回车 → 清空回车。
- 预期：全局搜索面板打开、「版本 5」组恰 5 条版本命中行（REQ-20261207-002 护栏面，应为绿）；版本页签行仍只渲染默认 3 个且 `#bldMoreVers` 保留（本单红灯面，断言失败形式与 SC-04 同源）；无匹配时面板呈现「未找到匹配结果」反馈；清空后面板关闭、页签行保持默认口径。
- 红灯（2026-12-08 实测）：败于搜索态页签清单 deepEqual（实际 `[]` vs [BLD-20261207-005 / -004 / -003]，`ERR_ASSERTION`，与 SC-04 同源）；其前面的面板侧断言全部为绿。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs",
  "method": "test_SC_BLD_LAYOUT_06_模块搜索过滤版本页签"
}
```

### SPEC-05 版本信息与操作随迁移不丢失

完整规格文字：版本信息与操作随迁移不丢失：原版本卡片上的信息与操作全部有去处——详情头部元信息行在现有「计划号 · 版本号 · 更新 · 发布于」后追加「· 阶段 <阶段> · N 个关联单」；「AI 完善 → 编辑 → 删除」三个操作按钮放在详情标题栏右侧（详情头部 `header.rel-detail-head` 内，与版本名称、元信息行同一栏，靠右对齐；容器沿用 `.bld-plan-acts`），不再渲染在概况步内容区顶部。三个按钮**只在「选择条目与提交」步渲染**：切到「挑选合并 / 文档与翻译 / 文档合并 / 发布」任一步时标题栏右侧不显示这三个按钮，切回「选择条目与提交」恢复。删除键排第三位，沿用 `data-ver-delete` 属性、quiet 弱化样式与 `aria-label="删除 <计划号>"`，删除作用于当前选中版本，确认弹窗与执行中防重复口径不变；编辑表单打开时「编辑」键让位（表单自带保存 / 取消）、「AI 完善」「删除」保留原位；已发布 / 合并中的禁用与提示文字不变。页签行内不渲染删除键（防误触）。

#### 正常流程

##### SC-05-1 页签精简与删除键详情位（修订既有用例 VC-02）

对应规格：SPEC-05（页签行无删除键；删除键详情位与禁用规则）、SPEC-02（页签行只放页签）。

- 前置数据：五状态版本（draft / merging / merged / 已发布 / failed；merging 瞬态不可静态铺设，随台账说明由 failed 承接）。
- 入口操作：进入发布页并依次选中 draft / merged / failed / 已发布版本。
- 预期：页签行无 `[data-ver-answer]`、`[data-ver-merge]`、`[data-ver-release]`、`[data-ver-release-view]`、`[data-ver-delete]` 与 `.card-acts`；操作行删除键随选中换绑（`data-ver-delete="<选中id>"`、aria-label「删除 <id>」、可删状态可用）；已发布选中时禁用并提示只读。
- 红灯（实测）：页签行数量 0 !== 1（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-ver-card.test.mjs",
  "method": "test_SC_BUILD_VC_02_页签精简与删除键详情位"
}
```

##### SC-05-2 标题栏三键与切步隐藏（修订既有用例 VC-03）

对应规格：SPEC-05（操作行三键与顺序）。

- 前置数据：五状态版本，选中 draft。
- 入口操作：进入概况步；依次切其余步骤再切回。
- 预期：详情标题栏右侧恰 3 键、顺序 answer → edit → delete；删除键绑定选中版本且 aria-label 带版本号；切其余步骤无概况入口，切回恢复。
- 红灯（本轮实测）：标题栏 0 !== 3 键（ERR_ASSERTION）（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-ver-card.test.mjs",
  "method": "test_SC_BUILD_VC_03_标题栏三键与切步隐藏"
}
```

##### SC-05-3 切换版本换绑与弹窗对单（修订既有用例 VC-04）

对应规格：SPEC-05（删除作用于当前选中版本）、SPEC-02（切换换绑）。

- 前置数据：五状态版本。
- 入口操作：选中 MERGED → 打开 AI 完善弹窗核对标题与提示词 → 关闭 → 选中 DRAFT → 点详情操作行删除键。
- 预期：AI 完善按钮与弹窗对当前选中版本（标题带 MERGED、提示词为其描述）；详情操作行删除键存在；删除确认框版本号与选中一致（DRAFT）。
- 红灯（实测）：详情操作行删除键 0 !== 1（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-ver-card.test.mjs",
  "method": "test_SC_BUILD_VC_04_切换版本换绑与弹窗对单"
}
```

##### SC-05-4 版本号与发布于显示（修订既有用例 VC-08）

对应规格：SPEC-05（元信息并入页签提示与详情头部）。

- 前置数据：五状态版本（version=0.5.1；MERGED 带 releasedAt）。
- 入口操作：点「更多」展开全部页签（SPEC-03 默认 3 个时 DRAFT 在截断区外；旧布局无「更多」为空操作）→ 选中 MERGED → 读 DRAFT 页签 title → 切选 DRAFT → 点「＋ 新建版本」。
- 预期：MERGED 页签 title 含 0.5.1 与「发布于」；DRAFT 页签 title 含 0.5.1 但不含「发布于」；详情头部元信息含 0.5.1、阶段、个关联单、发布于；DRAFT 详情元信息无「发布于」；创建表单含 `#bldNewVersion`。
- 红灯（实测）：MERGED 页签数量 0 !== 1（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-ver-card.test.mjs",
  "method": "test_SC_BUILD_VC_08_版本号与发布于显示"
}
```

### SPEC-06 非 git 仓库引导空态

完整规格文字：非 git 仓库引导空态：当前项目不是 git 仓库时，左缘导航仍在（两项可见、可点击切换），内容区渲染现有引导空态（「当前项目不是 git 仓库……可在终端执行 git init，或经 atb init 初始化」）；不渲染版本页签行、页签与「更多」「＋ 新建版本」按钮。

#### 异常流程

##### SC-07 非git仓库导航与空态

对应规格：SPEC-06。

- 前置数据：`git: false` 装配非 git 世界。
- 入口操作：进入发布页；点左缘「分支浏览」。
- 预期：`.bld-rail` 存在且两入口可见；内容区含「当前项目不是 git 仓库」；无页签行、无 `#bldMoreVers`、无 `#bldNewBtn`；分支态显示「分支浏览与同步需要 git 仓库」且分支入口高亮。
- 红灯（实测）：非 git 世界 `.bld-rail` 数量 0 !== 1（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs",
  "method": "test_SC_BLD_LAYOUT_07_非git仓库导航与空态"
}
```

### SPEC-07 空列表与加载异常

完整规格文字：空列表与加载异常：零版本时页签行容器仍在，显示现有空态文案「暂无版本计划：点右上「＋ 新建版本」从需求单 / Bug 单创建」，无「更多」按钮；发布模块读取失败的重试空态、分支读取失败重试等既有异常反馈一律不变。

#### 正常流程

##### SC-08 零版本页签行空态

对应规格：SPEC-07。

- 前置数据：零版本 lite 世界。
- 入口操作：进入发布页。
- 预期：页签行容器可见且含「暂无版本计划」；无页签、无 `#bldMoreVers`；`#bldNewBtn` 可见；详情区显示「点击上方版本页签查看详情」。
- 红灯（实测）：零版本页签行数量 0 !== 1（`ERR_ASSERTION`）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs",
  "method": "test_SC_BLD_LAYOUT_08_零版本页签行空态"
}
```

零版本空态的另一路验证见 VC-07（主分组 SPEC-05，含无 AI 完善入口断言）；读取失败 / 分支读取失败重试为护栏行为，由既有用例承接（见「护栏与既有机制」）。

## 修订记录（2026-12-08 第二轮，开发交回）

**冲突**：本单第 1 轮登记时，README「背景」把模块搜索写成「过滤结果实时更新列表」——这是 REQ-20261207-002 落地前的旧口径。据此登记的 SPEC-04 与 SC-06 断言的是「搜索词过滤版本页签行、全部匹配可见、无匹配显示『没有匹配的版本』、清空恢复默认截断」。但 dev 现状（002 已人工接受并合入）：模块搜索是全局右侧结果面板——`runSearch` 对发布视图只把关键词交给命中源（`setQuery`）并 `renderSearchHits()`，版本列表数据源 `filteredVersions()` 已回归全量口径（注释明说「版本卡片列表不再随搜索收窄」），命中由 `searchHits()` / `versionMatches()` 进右侧面板（版本命中行 = 版本名 + 计划号 + 当前阶段），清空搜索复位命中源并关面板。两套搜索 UX（列表收窄 vs 全局面板）互斥；002 是更晚经人工接受合入的规格，004 若按旧口径实现会让布局改动倒退搜索行为。

**裁定**：004 对齐 002——模块搜索框照常工作（002 既有行为不变），搜索时版本命中进全局搜索结果面板（面板行为由 002 用例承接）；版本页签行不随搜索词收窄，保持默认渲染口径（默认前 3 个 +「更多」，或展开后全部）；删除「有搜索词时不截断 / 无匹配显示『没有匹配的版本』」的页签行为。

**受影响面**：README「背景」搜索句、SPEC-04 全文（标题改为「模块搜索走全局面板、页签行不收窄」）、「验收条件」第 4 条、界面设计两处搜索描述；`ui-demo.html` 移除演示内搜索框与「有搜索词不截断、无更多」的演示逻辑（注明搜索为 002 全局面板，不在演示范围）；本文档的 SPEC-04 组规格引文、SC-06 用例、统计表 SPEC-04 行、红绿结果 SC-06 行；可执行用例 `scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs` 的 `test_SC_BLD_LAYOUT_06_模块搜索过滤版本页签`（方法名与引用块不变，断言改写为「面板侧护栏断言（绿）+ 页签侧本单断言（红）」）。其余用例（SC-01 ～ SC-05、SC-07、SC-08 与 `build-ver-card.test.mjs` 全部用例）断言未动。

**另记（给开发与后续轮次的提示，不在本单修改授权内）**：`scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs` 的 SP-05 断言「版本卡片保持全量三张」（`.rel-card[data-ver-id]` 恰 3 张，002 落地时版本还是卡片形态）——本单布局落地后卡片被页签行取代，该断言将失效，届时需按 002 条目自身流程修订为页签行等价口径（页签行不随搜索收窄）。

**复测命令与实测结果**（2026-12-08，在条目工作区实测）：

```bash
node --test scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs
node --test scripts/tests/ui/build/build-ver-card.test.mjs
npx eslint scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs scripts/tests/ui/build/build-ver-card.test.mjs --max-warnings 0
```

- 布局套件 8 例仍为红灯套件（0 通过 / 8 失败，全部 `ERR_ASSERTION`）：SC-01 / SC-02 / SC-07 红灯性质不变（`.bld-rail` 数量 0 !== 1）；SC-03 / SC-08 页签行 0 !== 1；SC-04 / SC-05 页签清单 deepEqual（实际 `[]`）；SC-06 红在其页签侧断言「搜索态版本页签行应保持默认渲染口径」（deepEqual 实际 `[]` vs [BLD-20261207-005, BLD-20261207-004, BLD-20261207-003]，与 SC-04 同源）——其前面的面板侧护栏断言（面板打开回显「v1」、「版本 5」组、5 条命中行恰为五个计划号）已执行且全部为绿，即 002 已合入行为按护栏复核通过。
- `build-ver-card.test.mjs` 8 例 5 红 3 绿（VC-01 / VC-05 / VC-06 绿），与本轮修订前一致，未受影响。
- ESLint 两文件均 0 错误 0 警告；布局套件全轮约 3.7 秒。

## 修订记录（2026-12-08 第三轮，开发交回：VC 选中口径与 SPEC-03 不自洽）

**冲突**：开发认领后指出，VC 套件的选中方式与 SPEC-03 不自洽——文件内 `f_selectVersion` 直接点 `[data-ver-id=…]`，但 SPEC-03 规定默认只渲染前 3 个页签；VC 夹具为五状态版本，`i_listVersions` 按创建倒序返回（id 越大越新），默认前 3 个是 BLD-20260921-005（failed）/ -004（已发布）/ -003（merged），而 VC-01 / VC-03 / VC-06 选的 DRAFT（-001）、VC-02 / VC-04 / VC-05 换绑链路里的 DRAFT 都在截断区外。红灯登记时旧卡片列表全量渲染，点击必中，问题未暴露；一旦开发按规格实现「默认 3 个 + 更多」，这些用例的点击会等待超时（不是断言红灯，属装配自伤）。VC-08 除选中外还要读 DRAFT 页签 title（预期 2），同样被截断挡住。

**裁定**：采用开发给出的第一方案「先展开」（第二方案「换 ≤3 夹具」会砍掉 VC-02 赖以验证的五状态覆盖，不取）：

1. `f_selectVersion` 增加展开前置：目标页签不在 DOM 时先点 `#bldMoreVers`（存在才点），再点页签选中。旧卡片布局与 ≤3 页签下目标页签已在 DOM，此前置为空操作，对现行红灯套件零影响。
2. VC-08 在读页签 title 前显式展开：`#bldMoreVers` 存在时点击，保证 DRAFT 页签已渲染。
3. 共享 helper `i_selectVersion` 不动：第三轮逐文件复核，其余发布页用例夹具 ≤2 版本，均无此问题（复核明细见「用例影响与既有用例核查」的第三轮段）。

**受影响面**：仅 `scripts/tests/ui/build/build-ver-card.test.mjs`——`f_selectVersion` 函数体、VC-08 用例体各加一段展开前置、文件头注释补选中口径约定；各用例断言、方法名与本文档登记的 code-ref 引用块（path / method）逐字未动，仍按领取时记录承接（不重跑红灯核验）。README / design / ui-demo 无需改动（SPEC-03 规格原文已含「点击更多后一次性渲染全部剩余页签，本次浏览会话内保持展开」，选中口径属用例操作方式，不是规格变化）。

**复测命令与实测结果**（2026-12-08，在条目工作区实测）：

```bash
node --test scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs
node --test scripts/tests/ui/build/build-ver-card.test.mjs
npx eslint scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs scripts/tests/ui/build/build-ver-card.test.mjs --max-warnings 0
```

- 布局套件 0 通过 / 8 失败（全部 `ERR_ASSERTION`），红灯点与第二轮记录一致。
- VC 套件 5 红 3 绿，红灯点逐项与第二轮记录一致（VC-02 页签行 0 !== 1；VC-03 操作行 2 !== 3；VC-04 详情删除键 0 !== 1；VC-07 引导文案；VC-08 MERGED 页签 0 !== 1）——展开前置在旧布局下为空操作，未移动任何红点。
- ESLint 两文件 0 错误 0 警告。

## 修订记录（2026-12-08 第四轮，开发交回：VC 套件首屏渲染落定竞态）

**现象**：布局实现落地后（开发提交 9ba2d591 停放在本工作区）实跑，布局套件 8 例全绿；VC 套件连跑 3 pass / 5 fail（VC-01 / VC-05 / VC-07 绿；VC-02 / VC-03 / VC-04 / VC-06 连跑时页签点击 30 秒超时，VC-08 连跑红、单跑绿）。开发交回证据（主仓 `agent-team-board/runtime/dispatch/runs/run-20261208-860/return-analysis-evidence.md`，含探针实测）定位为**用例侧首屏渲染竞态，不是实现缺陷**：`i_openBuild` 只等 `#buildView` 可见——loading 态「加载发布模块…」就满足这个条件；套件连跑时共享服务已经热了，从第 2 个用例起，`f_selectVersion` 里对 `[data-ver-id]` 与 `#bldMoreVers` 的 count 检查跑在 `/api/build/state` 数据渲染完成之前，读到 0/0，于是跳过点「更多」展开，SPEC-03 默认截断区外的 DRAFT 页签永远不会出现，后面的 `tab.click()` 只能等满 30 秒超时。VC-01 是套件首例（服务刚启动、数据渲染赶在首次读数前完成）不受影响；VC-05 首个选中目标 -004 在默认前 3 个之内、后续读数时渲染早已落定，也不受影响；VC-08 的首个计数读（`more.count()`）同理竞态——展开被跳过后读截断区外 DRAFT 页签 title 超时。旧卡片布局全量渲染时 `tab.click()` 的自动等待吸收了这个竞态，所以红灯登记期没有暴露。

**裁定**：在 VC 套件用例侧补「渲染落定等待」——文件内新增 `f_waitTabsRendered`（先等 `#buildView .rel-loading` 消失即 loading 态结束，再等 `.bld-ver-tabs` 可见；`render()` 是同步建树，页签行一出现就意味着默认 3 个页签与「更多」按钮已全部就位，之后的 count 读取不再与首屏数据加载竞态），`f_selectVersion` 展开判断前与 VC-08 显式展开读计数前各调一次。不动业务实现，也不动共享 helper `i_openBuild` / `i_selectVersion`（其余发布页套件夹具 ≤2 个版本、首个读数目标都在默认区内，第三轮复核结论不变；改共享 helper 会波及分支浏览、非 git、文档步等全部调用方，收益风险不匹配）。各用例断言、方法名与本文档登记的 code-ref 引用块（path / method）逐字未动，仍按领取时记录承接（不重跑红灯核验）。

**受影响面**：仅 `scripts/tests/ui/build/build-ver-card.test.mjs`——文件头注释补第四轮口径说明、新增 `f_waitTabsRendered` 函数、`f_selectVersion` 开头增一行落定等待、VC-08 读 `more.count()` 前增一行落定等待。README / design / ui-demo 无需改动（等待口径属用例装配方式，不是规格变化）。

**复测命令与实测结果**（2026-12-08，在条目工作区实跑 3 轮连跑，全部全绿）：

```bash
node --test scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs
node --test scripts/tests/ui/build/build-ver-card.test.mjs
npx eslint scripts/tests/ui/build/build-ver-card.test.mjs --max-warnings 0
```

- 第 1 轮：布局套件 0 失败、VC 套件 0 失败；第 2 / 3 轮：两套件各 8 tests / 8 pass / 0 fail。实现落地后本单登记用例由红灯登记态转为实测绿（红灯登记记录保留在上方各节，作为历史与核验依据）。
- ESLint 修订文件 0 错误 0 警告。
