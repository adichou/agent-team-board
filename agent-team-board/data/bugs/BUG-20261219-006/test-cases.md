# BUG-20261219-006 测试用例

## 用例统计

- **总数：4 例，全部为本单新登记红灯用例**（分析轮 4/4 红灯、断言失败 `ERR_ASSERTION`，2026-12-19 分析轮实测，四例红点一致：第⑬步实得「发布到上架目标（npm / App Store）」、期望按有效目标的设置页显示名）；新增 / 修订既有用例：0 例。本单实现后 4 例应全部转绿（SC-01 / SC-04 的转绿以 BUG-20261219-004 的有效目标判定合回 dev 为前提，见 design.md 风险与边界；**复核轮实测（2026-12-19）：004 已合回 dev，本工作区同步基线后 4/4 转绿**）。
- **各预期与用例对应**：EXPECT-01 → SC-01、SC-02、SC-03（三类有效目标各一形态）；EXPECT-02 → SC-04（存量保存与设置显示不一致，以设置页显示值为准）；EXPECT-03 → 既有行为护栏（豁免专用用例，见该条目说明）。
- **涉及文件与方法**：`scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs`——SC-01～SC-04（经 i_openBoard 装配 lite 链驱动生产前后端：发布经 POST /api/build-publish/from-build + start 创建并启动十三步动作清单；第⑬步名称读运行记录 run.json——发布页逐字渲染的同一字段——独立观测，不开发布页面；写法沿用 release-npm-effective-target-bug-20261219-004.test.mjs 的发布夹具）。本单只断言显示口径，第⑬步执行行为（是否真实上传）由 BUG-20261219-004 的用例承接，四例都不断言上传账本。
- **执行命令**（限本单范围）：`node --test scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs`
- **lint 命令**：`npx eslint --max-warnings 0 scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs`（当前 0 错误 0 警告）。
- **当前红绿与既有回归**：分析轮 4 例全部红灯（见上）；既有回归防线本轮不改动、不登记——「历史运行文案不改写」（EXPECT-03）与「其他步骤名称不变」由既有行为承接（运行记录写后不改、i_start 只重建未执行步骤、前端原样渲染记录字段），不新增与既有防线重复的护栏用例。

### 用例影响说明

- **不修订任何既有用例**。受影响入口反查（第⑬步名称的全部消费方，检索 `f_STEP_LABELS` 与「发布到上架目标」全仓引用）：生成方仅 `scripts/lib/build-publish.mjs` 的 f_STEP_LABELS → i_start 一处调用；消费方仅发布页 relStepRow 原样渲染运行记录的 label 字段（scripts/web/build.js，不做加工），无其他界面或接口消费这句文案。
- **逐文件核查结果**：`release-remote-links-req-20261214-013.test.mjs` 出现同款文案「发布到上架目标（npm / App Store）」——它是该用例**自种**的运行记录数据（测步骤链接渲染，不断言服务端生成的名称），本单改生成口径不影响它；`release-run-steps-req-20261215-004.test.mjs` 断言步骤键顺序与各步状态、不断言步骤名称文案，不受影响；其余 release-* / build-* 既有用例均不消费第⑬步名称生成逻辑。
- **用例文件形态说明**：领取回执的通用快照建议 TS 形态（.test.ts），本单按仓库 AGENTS.md 技术栈对照表与全仓现行形态写 `.test.mjs`——本仓 npm test 只发现 `scripts/tests/**/*.test.mjs`，ESLint 配置与红灯核验运行器（i_jsTestRunnerOf，清单 test 脚本未声明 TS 加载器 → 裸 node --test）都按 .mjs 装配；.ts 用例在本仓会被 npm test 漏收、核验属加载失败而非有效红灯。

## 具体用例

### EXPECT-01 发布步骤标签按有效上架目标显示：运行开始时第⑬步名称按项目「有效上架目标」写进运行记录，与设置页显示同一口径

预期文字（与 README 逐字一致）：**EXPECT-01 发布步骤标签按有效上架目标显示：运行开始时第⑬步名称按项目「有效上架目标」写进运行记录，与设置页显示同一口径**。

#### 正常流程

##### SC-01 npm配置有效时发布第⑬步显示NPM

- 对应预期：EXPECT-01（有效目标 npm 的显示形态）。
- 前置数据：全局发布配置（lite 内存卷 `~/.agent-team-board/build-publish.json`）releaseTargets 只有 `{ other: 'none' }`（当前项目键缺失 = 从未保存）；项目根 package.json 配置 name 与 publishConfig.registry 并真实提交进 main / dev；发布文档、版本计划（2.0.2）与已合入条目种子齐备；npm 命令在命令边界打桩（publish 成功）。
- 真实入口操作：POST /api/build-publish/from-build 创建运行、POST start 直接启动十三步动作清单，等运行收尾（succeeded / failed / canceled 任一终态）。
- 明确预期：第⑬步名称为「发布到上架目标（NPM）」（实现前实得「发布到上架目标（npm / App Store）」，红灯断言）；动作清单十三步齐全、第①步名称保持原文案（既有基线）。
- 独立观测：运行记录 run.json 的 steps 字段（发布页逐字渲染的同一事实源）。
- 当前结果：红灯——实得 `'发布到上架目标（npm / App Store）' !== '发布到上架目标（NPM）'`（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs",
  "method": "testNpmProjectPublishStepShowsNpmLabel"
}
```

##### SC-02 存量AppStore目标时发布第⑬步显示AppStore

- 对应预期：EXPECT-01（有效目标 app-store 的显示形态）。
- 前置数据：全局配置当前项目存量保存 `app-store`；package.json 只有 name（无 publishConfig.registry，npm 配置无效）并真实提交进 main / dev；其余夹具同 SC-01。
- 真实入口操作：创建发布运行并直接启动，等收尾。
- 明确预期：第⑬步按存量目标跳过（跳过说明沿用 App Store 分支原文案，既有基线）；名称为「发布到上架目标（App Store）」（红灯断言）。
- 独立观测：运行记录 steps 字段。
- 当前结果：红灯——实得 `'发布到上架目标（npm / App Store）' !== '发布到上架目标（App Store）'`（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs",
  "method": "testAppStoreTargetPublishStepShowsAppStoreLabel"
}
```

##### SC-03 未配置目标时发布第⑬步显示不涉及

- 对应预期：EXPECT-01（有效目标 none 的显示形态）。
- 前置数据：全局配置无当前项目键（从未保存）；package.json 只有 name（npm 配置无效）并真实提交进 main / dev；其余夹具同 SC-01。
- 真实入口操作：创建发布运行并直接启动，等收尾。
- 明确预期：第⑬步按未配置跳过（跳过说明沿用原文案，既有基线）；名称为「发布到上架目标（不涉及）」（红灯断言）。
- 独立观测：运行记录 steps 字段。
- 当前结果：红灯——实得 `'发布到上架目标（npm / App Store）' !== '发布到上架目标（不涉及）'`（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs",
  "method": "testNoneTargetPublishStepShowsNoneLabel"
}
```

### EXPECT-02 设置与存量保存不一致时以设置页显示值为准

预期文字（与 README 逐字一致）：**EXPECT-02 设置与存量保存不一致时以设置页显示值为准**。

#### 异常流程

##### SC-04 存量目标与npm配置不同时第⑬步以设置页显示值为准

- 对应预期：EXPECT-02（npm 配置有效 + 存量保存 app-store 的分叉形态——本单标题诉求的直接场景）。
- 前置数据：全局配置当前项目存量保存 `app-store` + package.json 配置 name 与 publishConfig.registry（设置页据此锁定显示 NPM）并真实提交进 main / dev；npm publish 打桩成功；其余夹具同 SC-01。
- 真实入口操作：创建发布运行并直接启动，等收尾。
- 明确预期：第⑬步名称为「发布到上架目标（NPM）」，不按存量 app-store 显示（红灯断言）；存量映射原样保留（releaseTargets.project 仍为 app-store，既有基线）。第⑬步实际执行行为（进入 npm 上传）由 BUG-20261219-004 承接，本例不断言。
- 独立观测：运行记录 steps 字段 + 配置文件原文。
- 当前结果：红灯——实得 `'发布到上架目标（npm / App Store）' !== '发布到上架目标（NPM）'`（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs",
  "method": "testDivergentStoredTargetShowsSettingsDisplayValue"
}
```

### EXPECT-03 已结束的历史运行保留原运行时文案（护栏，无需新用例）

预期文字（与 README 逐字一致）：**EXPECT-03 已结束的历史运行保留原运行时文案（护栏，无需新用例）**。

豁免专用用例：该预期是既有行为的回归保护——运行记录写后不改、i_start 只重建未执行步骤（已成功 / 已跳过步骤保留原记录）、前端原样渲染记录字段且无任何迁移逻辑，实现不新增代码路径，「保留原文案」当前已恒成立，无法构成有效红灯；逐项依据见根因分析与 design.md 方案第 3 点。既有防线由发布用例的运行记录读写形态自然承接，不新增与既有防线重复的护栏用例。

## 场景登记

- SCEN-01 npm 发布配置有效的项目发起发布：第⑬步名称显示「发布到上架目标（NPM）」，与设置页锁定显示一致（对应：EXPECT-01 SC-01）
- SCEN-02 存量保存 App Store 且未配置 npm 的项目发起发布：第⑬步显示「发布到上架目标（App Store）」，跳过说明沿用原文案（对应：EXPECT-01 SC-02）
- SCEN-03 未配置 npm 也从未保存目标的项目发起发布：第⑬步显示「发布到上架目标（不涉及）」（对应：EXPECT-01 SC-03）
- SCEN-04 npm 配置有效但存量保存目标不同（历史 App Store）：第⑬步以设置页显示值 NPM 为准、存量映射原样保留（对应：EXPECT-02 SC-04）
- SCEN-05 升级前结束的历史运行重新打开发布页：第⑬步保留当时原文案，不做追溯改写（对应：EXPECT-03）

## 未覆盖范围

- UC-01 第⑬步**跳过说明**（detail）文案不在本单范围：分析轮人工作答（q1）只口径「步骤标签」按设置页显示值显示；App Store 分支说明已点名目标、「未配置上架目标（npm / App Store）」列的是可选通道，维持现状。（结论：不处理——显示口径修正只作用于步骤名称，说明文案属另一处表达，如需对齐另行登记）
- UC-02 运行开始后的配置变更不回填已开始运行的清单文案：文案在运行开始时定格（与「历史不改写」同一留痕逻辑）；运行中改 package.json 或重新保存上架目标，不影响进行中运行第⑬步的名称。（结论：不处理——按记录当时事实的留痕口径接受，见 design.md 风险与边界）
