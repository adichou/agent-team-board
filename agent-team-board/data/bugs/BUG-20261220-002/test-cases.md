# 测试用例 — BUG-20261220-002

## 用例统计

- 总数：6 个红灯用例，全部登记在 SPEC-01 下（SC-01 至 SC-06）。它们都是**既有用例**（分别归属 REQ-20261216-008、REQ-20261218-002、REQ-20261218-008），本单不新写用例，只修订它们的夹具让它们恢复绿灯。
- 文件形态：`.test.mjs`，共 3 个文件，均在 `scripts/tests/bin/loop/` 下；不新建文件。
- 涉及文件与方法：
  - `scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`：`testRefineNextAnnotatesTypeScriptStack`、`testLoopPromptStatesTypeScriptConventions`、`testMixedStackAnnotationCoexists`
  - `scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs`：`testTypeScriptProjectHitsBoth`、`testMixedProjectHitsAll`
  - `scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs`：`testTsHintUsesStackDisplayName`
- 用例影响：本单修订 6 个既有用例的前置数据（夹具清单去掉继承来的 `atb` 段），断言不动。规格影响的反查清单见下方「影响说明」。
- 执行命令（在仓库根目录，先 `npm ci`）：
  - `node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`
  - `node --test scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs`
  - `node --test scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs`
- lint 命令：`npx eslint scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs --max-warnings 0`
- 当前结果（2026-12-20 实测，Node v22.12.0，本单工作区 = dev 0c371cfc9 的已提交代码，未带任何夹具修正）：lint 0 错误 0 警告；三个文件合计 21 例，15 绿 6 红，红的就是下列 6 例，失败类型均为 `ERR_ASSERTION`。
- 入口与分区：bin 分区。三个文件都经模拟 Agent（`i_createMockAgent`）完整执行 `atb` CLI（`refine next`、`loop prompt` 等），断言落在 CLI 真实输出上；夹具装配函数分别是各文件的 `f_seedWorld` / `f_manifest`。
- 转绿方式：开发按 design.md「修法」在 3 处夹具装配里加 `delete manifest.atb`，6 例即恢复绿灯；主仓 dev 工作区已有一份未提交的同样修正可作参考。

## 影响说明

规格改动的是「从本仓清单复制出假项目清单」这件事，所以反查范围 = 所有读取本仓真实 package.json 来造夹具的测试文件。反查方法：在 `scripts/tests` 下检索读取仓库根 `package.json` 的写法，共 20 个文件；逐个对照本单工作区 dev 代码的全量测试结果判定是否受影响。

反查结论：复制本仓清单的 20 个文件里，只有 4 个文件的夹具依赖「按 typescript 依赖自动识别为 TypeScript」并在 dev 上红灯；其余 16 个文件绿灯（本单工作区全量测试实测，见「核对记录」）。

| 测试文件 | 夹具是否依赖「按 typescript 自动识别为 TS」 | dev 上是否红灯 | 结论 |
| --- | --- | --- | --- |
| bin/loop/stack-aware-prompts-req-20261216-008 | 是（typescript / swift 参数） | 是，3 例 | 本单修订（SC-01 至 SC-03） |
| bin/loop/lang-router-req-20261218-002 | 是（typescript / swift 参数） | 是，2 例 | 本单修订（SC-04、SC-05） |
| bin/loop/lint-hint-stack-req-20261218-008 | 是（stack 参数） | 是，1 例 | 本单修订（SC-06） |
| bin/tasks/refine-stack-mismatch-bug-2026121717 | 是（夹具前提是「按依赖识别为 TS」的项目） | 是，2 例 | 不归本单：人工答复写明归 BUG-20261220-001（UC-01） |
| bin/tasks/manifest-language-req-20261218-014 | 否（夹具自己声明 atb.language，正是被测对象） | 否 | 不受影响 |
| bin/tasks/refine-verification-req-20261124-002、refine-autocommit-bug-20261125-001、spec-mapping-no-dedicated-case-req-20260916-008、refine-existing-refs-bug-20261128-008、autoplan-doc-commit-bug-20261129-004、refine-pending-gate-req-20261106-006、refine-scenario-gate-req-20261212-003、refine-scenario-gate-bug-20261215-002、analysis-test-result（ui/requirements） | 否（复制清单只是让假项目能跑 atb，不断言技术栈标注） | 否（原先因 017 门槛红的 50 例已随 014 转绿） | 不受影响，已核对 |
| bin/tasks/refine-spec-baseline-req-20261201-001、refine-done-reject-no-item-ids-bug-20261212-009、case-registration-req-20261125-004、dev-report-spec-mapping-req-20261201-003、report-mapping-feedback-no-item-ids-bug-20261212-009、swift-stack-req-20261215-002、bin/commands/code-parser-req-20261218-004 | 否 | 否 | 不受影响，已核对 |


## 具体用例

### SPEC-01 夹具语言不继承宿主仓声明

夹具语言不继承宿主仓声明：从本仓 package.json 复制出假项目清单的测试夹具，必须去掉复制来的 `atb` 段，使夹具项目语言只由夹具参数决定；TS / 混合栈夹具重新被识别为 TypeScript / 混合栈，stack-aware-prompts SC-01/02/03、lang-router SC-02-01/SC-02-03、lint-hint-stack SC-02 共 6 个既有用例恢复绿灯，业务断言不改。

##### SC-01 TS 项目的分析领取提示标注 TypeScript 并写明生成约定

- 对应规格：SPEC-01。
- 既有用例：`stack-aware-prompts-req-20261216-008` 的「SC-01 TS项目分析领取提示标注TypeScript并写明生成约定」（归属 REQ-20261216-008）。
- 前置数据：夹具复制本仓清单并声明 typescript 依赖，构成 TS 项目世界。
- 输入：经模拟 Agent 执行 `atb refine next`。
- 预期：领取提示的技术栈标注含 TypeScript，并写明 TS 的生成约定。
- 当前红灯原因：夹具清单带着本仓的 `atb.language = js`，项目被判成纯 JS，标注是「Node.js」；断言「TS 项目的分析领取提示技术栈标注应含 TypeScript」失败。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs",
  "method": "testRefineNextAnnotatesTypeScriptStack"
}
```

##### SC-02 TS 项目的开发调度提示词写明同一生成约定

- 对应规格：SPEC-01。
- 既有用例：`stack-aware-prompts-req-20261216-008` 的「SC-02 TS项目开发调度提示词写明同一生成约定」（归属 REQ-20261216-008）。
- 前置数据：同 SC-01 的 TS 项目世界。
- 输入：经模拟 Agent 生成开发主调度提示词（`atb loop prompt`）。
- 预期：调度提示词技术栈标注含 TypeScript，并写明与分析领取相同的生成约定。
- 当前红灯原因：同 SC-01，标注是「Node.js」；断言「TS 项目的开发调度提示词技术栈标注应含 TypeScript」失败。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs",
  "method": "testLoopPromptStatesTypeScriptConventions"
}
```

##### SC-03 混合栈项目技术栈标注并存且生成约定并存

- 对应规格：SPEC-01。
- 既有用例：`stack-aware-prompts-req-20261216-008` 的「SC-03 混合栈项目技术栈标注并存且生成约定并存」（归属 REQ-20261216-008）。
- 前置数据：夹具复制本仓清单、声明 typescript 依赖并附 Package.swift，构成 TS + Swift 混合栈世界。
- 输入：经模拟 Agent 执行 `atb refine next`。
- 预期：技术栈标注同时含 TypeScript 与 Swift，两种栈的生成约定并存。
- 当前红灯原因：标注是「Node.js + Swift」，缺 TypeScript；断言要求 TypeScript 标注并存，失败。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs",
  "method": "testMixedStackAnnotationCoexists"
}
```

##### SC-04 TS 项目命中 js 与 ts 且主栈为 ts

- 对应规格：SPEC-01。
- 既有用例：`lang-router-req-20261218-002` 的「SC-02-01 TS项目命中js与ts且主栈为ts」（归属 REQ-20261218-002）。
- 前置数据：夹具复制本仓清单并声明 typescript 依赖，构成 TS 项目世界。
- 输入：经模拟 Agent 执行 `atb loop prompt`。
- 预期：调度提示词成功生成，技术栈标注含 TypeScript，且保留 Node.js 标注（js 同时命中）。
- 当前红灯原因：标注只有「Node.js」；断言「调度提示词技术栈标注应维持现状（TypeScript）」失败。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testTypeScriptProjectHitsBoth"
}
```

##### SC-05 混合项目全部命中且主栈为 swift

- 对应规格：SPEC-01。
- 既有用例：`lang-router-req-20261218-002` 的「SC-02-03 混合项目全部命中且主栈为swift」（归属 REQ-20261218-002）。
- 前置数据：夹具复制本仓清单、声明 typescript 依赖并附 Package.swift，构成混合栈世界。
- 输入：经模拟 Agent 执行 `atb loop prompt`。
- 预期：技术栈标注含 TypeScript、Swift 与 Node.js（全部命中，主栈为 Swift）。
- 当前红灯原因：标注是「Node.js + Swift」，缺 TypeScript；断言要求全部命中，失败。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs",
  "method": "testMixedProjectHitsAll"
}
```

##### SC-06 TS 项目提示语言显示名与配置按栈取值

- 对应规格：SPEC-01。
- 既有用例：`lint-hint-stack-req-20261218-008` 的「SC-02 TS项目提示语言显示名与配置按栈取值」（归属 REQ-20261218-008）。
- 前置数据：夹具复制本仓清单（含 typescript 依赖），构成 TS 项目世界。
- 输入：经模拟 Agent 执行 `atb refine next`。
- 预期：提示里的语言显示名与 lint 配置文件名按 TypeScript 栈取值。
- 当前红灯原因：项目被判成纯 JS，回执里没有「TypeScript 项目规范」字样；断言「TS 项目回执应写「TypeScript 项目规范」」失败。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs",
  "method": "testTsHintUsesStackDisplayName"
}
```

### 预期行为对照 EXPECT-01：从本仓清单复制出来的夹具清单不继承 atb.language，TS / 混合栈夹具重新被识别为对应技术栈，6 个既有用例恢复绿灯

本预期行为由规格 SPEC-01 承载，用例见上方 SPEC-01 条目的 SC-01 至 SC-06（同一批用例，不重复登记引用块）。

## 场景登记

- SCEN-01 TS 项目夹具（复制本仓清单 + 声明 typescript）被识别为 TypeScript，领取提示与调度提示词标注正确（对应：EXPECT-01）。
- SCEN-02 混合栈夹具（复制本仓清单 + typescript + Package.swift）技术栈标注全部命中、主栈为 Swift（对应：EXPECT-01）。
- SCEN-03 TS 项目夹具的 lint 提示按 TS 栈取值（对应：EXPECT-01）。
- SCEN-04 纯 JS 夹具（复制本仓清单、不声明 typescript）仍识别为纯 JS，不受本次夹具修订影响（对应：EXPECT-01）。
- SCEN-05 原先因 017 门槛红灯的 50 例保持绿灯（处置：UC-04）。
- SCEN-06 `refine-stack-mismatch-bug-2026121717` 夹具同样继承了 `atb.language`（处置：UC-01）。
- SCEN-07 本仓真实清单显式声明语言为 js（处置：UC-03）。
- SCEN-08 多栈命中同一 lint 脚本时 `npm run lint` 的执行次数（处置：UC-02）。

## 未覆盖范围

- UC-01 `scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` 的 SC-01 / SC-02（处置：UC-01）（结论：另立单——BUG-20261220-001：人工答复写明该文件的修订归 001；修法与本单相同，即夹具清单去掉 `atb` 段）。
- UC-02 cron-lint-npm-run SC-LN-02 与 REQ-20261218-014 SC-14 的规格冲突（处置：UC-02）（结论：另立单——BUG-20261220-007：两条规格对同一场景要求相反，由 007 承接并等人工裁决以哪条为准）。
- UC-03 本仓清单显式声明 `atb.language = js`（处置：UC-03）（结论：不处理——已由 REQ-20261218-014 的 SC-20 覆盖，见 `scripts/tests/config/package.test.mjs`，本单不重复登记）。
- UC-04 原先 50 例红灯恢复绿灯（处置：UC-04）（结论：不处理——是 014 合回的自然结果，已用三份全量测试日志逐项核对为转绿，不设专用用例）。
- UC-05 界面时序间歇红灯（retire-batch-settings SC-07、release-skipped-npm SC-03）（处置：UC-05）（结论：不处理——界面时序间歇红灯，与语言识别无关，不属于本单缺陷；是否另行登记已在 README「待人工确认」提请人工决定）。

## 核对记录

全量测试三份日志的对照（主仓 `agent-team-board/runtime/dispatch/`）：

| 日志 | 被测提交 | 用例数 | 失败 | 说明 |
| --- | --- | --- | --- | --- |
| fulltest-2026-12-20T05-15-10-245Z.log | 1707348b8（不含 014） | 2380 | 51 | 50 例为 017 门槛直接或连带红灯 + 1 例间歇红灯 |
| fulltest-2026-12-20T05-37-53-420Z.log | c1a54c5f6（含 014） | 2400 | 11 | 原 50 例全部转绿；新红 8 例夹具继承声明 + 2 例间歇 + 1 例归 007 |
| fulltest-2026-12-20T05-48-47-813Z.log | d7c80db06（含 014 与 dev 工作区未提交的 8 例夹具修正） | 2400 | 2 | 只剩 retire-batch-settings SC-07（间歇）与 cron-lint-npm-run SC-LN-02（007） |

本单工作区复测（2026-12-20，dev 0c371cfc9 的已提交代码，不带任何未提交修正）：2400 例，失败 14 = 夹具继承声明的 8 例（本单 6 例 + 归 001 的 2 例）+ cron-lint-npm-run SC-LN-02（007）+ retire-batch-settings SC-07（间歇）+ deferred-mergeback-server-timer 1 例与 release-stability SC-05 / SC-06 / SC-08 共 4 例。后面这 5 例由 BUG-20261219-016（cron 改经 `npm run lint` 执行）引起，与语言识别无关，主仓 dev 工作区已有未提交的夹具修正；它们不归本单，由哪一单入库：待确认。

## 已核对（原 50 例红灯，已随 REQ-20261218-014 转绿，本单不再修订、不登记引用）

合回前失败名单（`fulltest-2026-12-20T05-15-10-245Z.log`）逐文件如下；这些文件在合回后两份日志里均已通过：

- `scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs`：SC-08、SC-09、SC-10、SC-11、SC-12、SC-15、SC-18、SC-19、SC-20、SC-22、SC-23、SC-25、SC-27、SC-29（14 例）
- `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs`：SC-01 至 SC-12（12 例）
- `scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs`：1.1、1.4、2.1a、2.2、4.1b（5 例）
- `scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs`：SC-01 至 SC-04（4 例）
- `scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs`：SC-03、SC-04、SC-05、SC-06（4 例）
- `scripts/tests/bin/tasks/refine-pending-gate-req-20261106-006.test.mjs`：护栏 2 例
- `scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs`：护栏 2 例
- `scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs`：SC-01、SC-02（2 例）
- `scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs`：SC-02
- `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`：SC-07、SC-17（2 例）
- `scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs`：「BUG 对应 EXPECT 与 SC 完成成功」1 例
- `scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs`：SC-01
- 合计 50 例（14 + 12 + 5 + 4 + 4 + 2 + 2 + 2 + 1 + 2 + 1 + 1）。同一日志里另有 `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` 的 SC-07 为间歇红灯，不计入这 50 例。
