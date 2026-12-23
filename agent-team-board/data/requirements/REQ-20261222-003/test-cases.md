# 测试用例 — REQ-20261222-003 ATB 通过 atb-lintest 统一执行和核验 Swift 范围测试

## 用例统计

- **登记红灯用例 10 个**（SC-01 ～ SC-10，2026-12-22 已逐一真实执行并确认为有效断言红灯 ERR_ASSERTION）；**开发阶段（run-20261222-1345）全部转绿**：SPEC-01 × 2（SC-01、SC-02）、SPEC-02 × 1（SC-01，与 SPEC-01 共用同一方法）、SPEC-03 × 1（SC-03）、SPEC-04 × 2（SC-04、SC-05）、SPEC-05 × 1（SC-06）、SPEC-06 × 1（SC-02，与 SPEC-01 共用同一方法）、SPEC-07 × 1（SC-07）、SPEC-08 × 3（SC-08、SC-09、SC-10）、SPEC-09 × 1（SC-10，与 SPEC-08 共用同一方法——已交付插件契约形态的相邻行为；两路径真实联调验收无专用红灯用例，理由见该节）。开发未新增用例，引用块与分析登记逐字一致。
- **登记方式与语言口径**：本仓库是 Node 项目，根目录没有 Package.swift，Swift 引用的核验命令在仓库根无法执行；本单待验证的行为是「ATB 对已接入 atb-lintest 项目的判定、命令路由与结果核验」，以驱动真实 ATB 入口的 Node 用例登记（`code-ref-js` 围栏），Swift 清单与测试源码作为输入数据在内存世界装配，swift 在外部命令边界装配响应（命令账本 argv / cwd 作路由观测面）。
- **红灯的验证方式**：每例的预期在当前 dev 代码上不成立——判定扩展（SC-01 ～ SC-04、SC-06）修复前项目被误判 V1（裸 swift test --filter）或红灯核验整体跳过（SC-01 实测账本为空：litenvi 生效判定未命中，`i_verifyRefineTests` 早退）；汇总与分类（SC-05、SC-07 ～ SC-10）修复前分别按轮次汇总放行（merged 1 !== 0）、只回显退出码与原始输出、无分类措辞。执行命令：`node --test scripts/tests/<分区>/<文件>`（单例加 `--test-name-pattern "^<用例名>$"`）；lint：`npm run lint`（三份文件 0 错误 0 警告）。
- **涉及的测试文件与方法**：
  - `scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs`：testRefineVerificationRoutesPluginEntryForLintestDependency（SC-01，SPEC-01 / SPEC-02 共用）、testMergebackRoutesPluginEntryForLintestDependency（SC-02，SPEC-01 / SPEC-06 共用）、testBatchRerunRoutesPluginEntryForLintestDependency（SC-06）、testMergebackRejectsSummaryOnlyEvidence（SC-07）、testMergebackClassifiesBuildFailure（SC-08）、testMergebackClassifiesAssertionFailure（SC-09）、testRefineVerificationClassifiesPluginCapabilityMissing（SC-10）。
  - `scripts/tests/ui/requirements/lintest-manual-run-req-20261222-003.test.mjs`：testManualCardRunRoutesPluginEntryForLintestDependency（SC-03）。
  - `scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs`：testConfirmReverifyRoutesPluginEntryForLintestDependency（SC-04）、testConfirmReverifyRejectsTargetZeroMatch（SC-05）。
- **用例影响与变更说明**（本单登记用例 10 个全部为本单新增；既有用例修订与不修改核查见下表，按被改动入口反查既有测试）：

| 既有用例（编号与来源） | 实际文件 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 |
| --- | --- | --- | --- | --- |
| REQ-20261216-012 SC-01 变体②「只有 atb-lintest 插件不得判 V2」 | `scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` | SPEC-01 把 `.plugin` 声明 atb-lintest 单独作为已接入命中来源 | 该夹具形态（`.plugin` 声明、无 litenvi-swift）从「误判对照」变为「已接入」，原断言「不得判 V2」失效 | 修订动作（对照形态改由「仅注释」「仅 litenvi-swift」变体承担、该夹具断言改为按已接入形态执行，回调名与登记引用不变）已由分析轮定稿（run-20261222-225116-938d）：变体②断言与场景/变体注释按 SPEC-01 修订，文件头覆盖面描述同步改按新判定来源，4/4 通过；开发轮（run-20261222-1345）曾执行同内容修订、上报被用例保护拦下后按机制交回分析（见 design.md「收尾状态」与 test-report.md「上报经过」） |
| REQ-20261216-012 SC-01 ～ SC-04 共用世界装配 `f_loopWorld` 默认 lintest 槽响应 | 同上文件 | SPEC-07 收口后范围执行只认方法级 ✔/✘ 记录 | 原默认响应只带「Test run with N tests passed」轮次汇总，修订后按零匹配拦截、SC-02/SC-03 V2 变体合回前验证误报失败（夹具装配数据问题，非断言预期变化） | 响应装配修订（带 `--filter` 的插件范围调用补登记方法的方法级 ✔ 记录，全量槽形态不变）已由分析轮定稿并回归通过（SC-01 ～ SC-04 断言预期全部不变，4/4）；同上随用例保护交回分析轮一并定稿 |
| REQ-20261216-012 SC-02 ～ SC-04、BUG-20261221-011 SC-01 ～ SC-05、BUG-20261222-005 显示名两例、BUG-20261215-018 SC-01 ～ SC-06、REQ-20261216-012 确认复验 SC-04 | `swift-mode-routing` / `swift-suite-filter` / `case-run-swift` / `swift-confirm-reverify` 各文件 | SPEC-01 判定扩展、SPEC-07 汇总放行收口 | 各夹具为 V1 形态清单（无 atb-swift-lint 依赖、无 `.plugin` 声明）判定结果不变；范围执行响应均带方法级 ✔/✘ 或显示名记录，不依赖 V2 汇总放行 | 不受影响，不修改；核查依据：判定扩展只放宽「已接入」命中面（新增 atb-swift-lint 依赖来源），汇总收口只移除「无方法级记录时的汇总放行」分支，带记录的响应不受影响 |
| REQ-20261215-002 / BUG-20261215-015 / 017（Swift 栈既有护栏） | `swift-stack` / `swift-filter` / `swift-manifest` 各文件 | SPEC-02 用例标识沿用「目标.类型链/方法」字面量形态 | 实参构造与目标推导口径在本单不变 | 不受影响，不修改 |

## 具体用例

### SPEC-01 已接入判定（SwiftPM 清单来源）与 V1 回退

规格原文：**已接入判定（SwiftPM 清单来源）与 V1 回退。** 受检目录 Package.swift 的 `.package` 参数体含 atb-swift-lint 依赖声明（本地 path 与远端 url 形态等价，如 `.package(path: "../atb-swift-lint")`），或 `.plugin` 参数体含 atb-lintest（既有插件自声明形态保留），任一命中即判为「已接入 atb-lintest」，Swift 范围执行与全量验证按已接入形态走插件入口；litenvi-swift 依赖不再作为判定要素（测试库依赖与是否接入测试命令插件无关）。litenvi 生效判定（分析红灯核验的 v2 合同门槛，litenvi-policy）按同一清单来源同步修正：声明 atb-swift-lint 依赖或 `.plugin` 声明 atb-lintest 的 Swift 项目按「litenvi 生效」处理，红灯核验合同照常执行，不再因缺 litenvi-swift 声明整体跳过。依赖名仅出现在注释或普通字符串字面量不参与判定；清单无法读取或解析时按 V1（裸 swift test）回退执行并在该次验证记录注明原因（既有口径保留）。边界：本规格只覆盖 Package.swift 声明来源；Xcode 工程仅在 project.pbxproj 声明包依赖的识别归 BUG-20261222-010，本单不改其范围。

##### SC-01 分析红灯核验对 atb-swift-lint 依赖项目真实执行并走插件范围入口

- 对应规格：SPEC-01（生效判定 + 执行模式判定）、SPEC-02（本规格的红灯核验入口同一用例承载）。
- 输入与操作：litenvi-swift / cam-media-man 现场形态清单（`.package(path: "../atb-swift-lint")`，无 `.plugin`、无 litenvi-swift 依赖）+ struct DemoTests 内登记用例；模拟 Agent 领取分析、登记 code-ref-swift 引用后 refine done。
- 预期：refine done 核验流程真实执行登记用例（不得因 litenvi 生效判定未命中而整体跳过），且范围调用为 `swift package --disable-sandbox atb-lintest --filter DemoTests.DemoTests/testExample`。当前红灯点：红灯核验整体跳过，swift 账本为空（2026-12-22 实测 `实际账本 []`）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testRefineVerificationRoutesPluginEntryForLintestDependency

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testRefineVerificationRoutesPluginEntryForLintestDependency"}
```

##### SC-02 合回前验证与合回后复验按已接入形态走插件范围入口

- 对应规格：SPEC-01、SPEC-06（合回两阶段的入口形态同一用例承载）。
- 输入与操作：同 SC-01 清单形态；loop 上报（工作区条目登记引用）后 loop mergeback（合回前验证在工作区、合回后复验在 dev 检出，两阶段各一轮）。
- 预期：两阶段范围调用均为 `swift package --disable-sandbox atb-lintest --filter DemoTests.DemoTests/testExample`。当前红灯点：两阶段均按 V1 走裸 `swift test --filter`（2026-12-22 实测账本两条 `["test","--filter",…]`）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testMergebackRoutesPluginEntryForLintestDependency

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testMergebackRoutesPluginEntryForLintestDependency"}
```

### SPEC-02 分析红灯核验按已接入形态执行

规格原文：**分析红灯核验按已接入形态执行。** 登记 code-ref-swift 引用的条目在完善回执核验时，已接入项目经插件范围入口逐方法真实执行（ATB 传登记用例标识——沿用「目标.类型链/方法」字面量形态直至上游契约定案，定案后按契约映射并在设计文档记录），要求有效断言红灯（✘/结构化失败记录、退出码一致）；V1 与判定回退项目保持既有 `swift test --filter`；零匹配与编译失败不构成红灯并给可定位诊断。

##### SC-01 登记引用经已接入形态插件范围入口核验（与 SPEC-01 SC-01 为同一用例）

- 对应规格：SPEC-02（主分组 SPEC-01）。
- 输入与操作：同 SPEC-01 SC-01——refine done 红灯核验正是本规格的执行入口，实参形态断言即本规格「ATB 传登记用例标识」的验证。
- 预期：核验范围调用为 `swift package --disable-sandbox atb-lintest --filter DemoTests.DemoTests/testExample`。当前红灯点：核验整体跳过、无任何范围调用（2026-12-22 实测账本为空）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testRefineVerificationRoutesPluginEntryForLintestDependency

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testRefineVerificationRoutesPluginEntryForLintestDependency"}
```

### SPEC-03 看板手动测试按已接入形态执行

规格原文：**看板手动测试按已接入形态执行。** 条目测试卡单方法运行与「运行整个文件」在已接入项目经插件范围入口逐方法执行（用例标识形态同 SPEC-02）；V1 项目保持既有形态；通过判定与执行记录核对口径两种形态一致；零匹配不假通过（既有口径保留）。

##### SC-03 测试卡单方法运行对 atb-swift-lint 依赖项目走插件范围入口

- 对应规格：SPEC-03。
- 输入与操作：atb-swift-lint 依赖形态清单 + Tests/ExampleTests.swift 含 testSave；经 /api/testing/case-run 单跑 testSave（页面「运行」同一接口）；swift 装配为该实参通过。
- 预期：运行通过且恰一次 swift 调用，argv 为 `["package","--disable-sandbox","atb-lintest","--filter","ExampleTests.ExampleTests/testSave"]`、cwd 为项目根。当前红灯点：实际为 `["test","--filter",…]`（2026-12-22 实测）。
- 实际文件/方法：`scripts/tests/ui/requirements/lintest-manual-run-req-20261222-003.test.mjs` → testManualCardRunRoutesPluginEntryForLintestDependency

```code-ref-js
{"path": "scripts/tests/ui/requirements/lintest-manual-run-req-20261222-003.test.mjs", "method": "testManualCardRunRoutesPluginEntryForLintestDependency"}
```

### SPEC-04 待人工确认重新核验按已接入形态执行并补齐零匹配拦截

规格原文：**待人工确认重新核验按已接入形态执行并补齐零匹配拦截。** 挂起确认的重新核验对登记涉及的 Swift 用例按受检目录判定形态选择运行器（已接入走插件范围入口、V1 保持 `swift test --filter 目标`）；该次执行结果中没有任何用例执行记录（零匹配）时不得按通过写回复核记录，结论注明零匹配与所用命令；真实失败保留可定位诊断（既有口径）。

##### SC-04 重新核验对 atb-swift-lint 依赖项目走插件范围入口

- 对应规格：SPEC-04。
- 输入与操作：atb-swift-lint 依赖形态清单 + 涉及 Swift 文件以含单号消息入库；任务页确认卡点「重新核验」；目标过滤实参装配为通过。
- 预期：核验通过且 swift 调用为 `swift package --disable-sandbox atb-lintest --filter ExampleTests`、项目根执行。当前红灯点：实际为裸 `swift test --filter`（2026-12-22 实测账本 `["test","--filter","ExampleTests"]`）。
- 实际文件/方法：`scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs` → testConfirmReverifyRoutesPluginEntryForLintestDependency

```code-ref-js
{"path": "scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs", "method": "testConfirmReverifyRoutesPluginEntryForLintestDependency"}
```

##### SC-05 重新核验零匹配不得按通过写回

- 对应规格：SPEC-04（零匹配拦截）。
- 输入与操作：既有 V2 双要素清单（隔离判定因素）；目标过滤实参装配为退出码 0、输出无任何用例记录；点「重新核验」。
- 预期：核验测试结论为不通过（零匹配拦截）。当前红灯点：结论按通过写回（`test.ok true !== false`，2026-12-22 实测——现行重新核验只看退出码）。
- 实际文件/方法：`scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs` → testConfirmReverifyRejectsTargetZeroMatch

```code-ref-js
{"path": "scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs", "method": "testConfirmReverifyRejectsTargetZeroMatch"}
```

### SPEC-05 全量失败显式复跑按已接入形态执行

规格原文：**全量失败显式复跑按已接入形态执行。** 合回后全量失败后解析失败方法清单（✘ 用例行或结构化失败结果），显式重跑（`loop fulltest --rerun`）对每个失败方法经所用形态的范围入口逐方法执行（用例标识形态同 SPEC-02）；重跑轮次、逐方法命令与结果记入全量测试记录与日志（既有口径），重跑全部转通过整轮按通过留痕、仍失败按真实退出码留痕。

##### SC-06 全量失败重跑对 atb-swift-lint 依赖项目走插件范围入口

- 对应规格：SPEC-05（关联 SPEC-01 判定扩展）。
- 输入与操作：atb-swift-lint 依赖形态清单 + struct DemoSuite 内 testSave / testDelete；全量槽首轮返回 ✘ 两方法（退出码 1）、范围槽按方法回通过；合回（首轮全量失败留痕）后执行 `loop fulltest --rerun`。
- 预期：重跑对两个失败方法逐方法发起 `swift package --disable-sandbox atb-lintest --filter DemoTests.DemoSuite/testSave`（与 testDelete）。当前红灯点：重跑按 V1 走裸 `swift test --filter`（2026-12-22 实测两条 `["test","--filter",…]`）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testBatchRerunRoutesPluginEntryForLintestDependency

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testBatchRerunRoutesPluginEntryForLintestDependency"}
```

### SPEC-06 合回前验证与合回后复验按已接入形态执行

规格原文：**合回前验证与合回后复验按已接入形态执行。** 合回前在条目工作区、合回后复验与清理复验在 dev 检出上，分别按该目录清单判定形态执行登记的 Swift 用例（插件范围入口逐方法、用例标识形态同 SPEC-02）；受检目录与运行结论记入验证记录；零匹配保护保持——登记用例没有执行证据时补零匹配失败结论、阻断对应步骤（既有口径保留）。

##### SC-02 合回两阶段按已接入形态执行登记用例（与 SPEC-01 SC-02 为同一用例）

- 对应规格：SPEC-06（主分组 SPEC-01）。
- 输入与操作：同 SPEC-01 SC-02——合回前验证与合回后复验正是本规格的两阶段入口，实参与入口形态断言即本规格的验证；零匹配保护为既有护栏（BUG-20261222-005 显示名两例与 REQ-20261215-002 合回零匹配用例承接，不另行登记）。
- 预期：两阶段范围调用均为已接入形态字面量实参。当前红灯点：两阶段均按 V1 走裸 `swift test --filter`（2026-12-22 实测）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testMergebackRoutesPluginEntryForLintestDependency

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testMergebackRoutesPluginEntryForLintestDependency"}
```

### SPEC-07 结构化结果逐条核验，每条登记用例都有实际执行证据

规格原文：**结构化结果逐条核验，每条登记用例都有实际执行证据。** 已接入项目的范围执行结果按插件结构化结果逐条核对登记用例：该用例的实际执行结果与平台随结论落痕，中文显示名仍关联原用例（显示名作为执行证据的关联形态保留，BUG-20261222-005 口径不变）；插件结果中没有该登记用例的执行记录时，不得以正数轮次汇总（如「Test run with N tests passed」）冒充该用例的执行证据——汇总只能作辅助信息，一个请求内请求的用例未执行（部分未执行）时整体判失败、不得报通过。该口径取代 `i_swiftRangeExecuted` 的 V2 汇总放行（BUG-20261222-005 时代无方法级记录时的过渡口径；其方法名与显示名匹配口径保留）。

##### SC-07 汇总不能冒充登记用例的执行证据

- 对应规格：SPEC-07（部分未执行不得报通过）。
- 输入与操作：既有 V2 双要素清单（隔离判定因素）+ struct DemoTests 内登记用例；范围执行装配为退出码 0、输出只有「✔ Test run with 2 tests passed」轮次汇总、无任何用例记录；loop 上报后 mergeback。
- 预期：合回被拦截（merged 为 0），失败结论可定位到执行证据缺失。当前红灯点：按轮次汇总放行、合回成功（2026-12-22 实测 `merged 1 !== 0`）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testMergebackRejectsSummaryOnlyEvidence

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testMergebackRejectsSummaryOnlyEvidence"}
```

### SPEC-08 五类结论分类与禁止静默回退

规格原文：**五类结论分类与禁止静默回退。** 插件范围执行的结论按五类区分并随诊断、账本与留痕注明：断言失败（用例已执行且断言/测试失败）、编译失败（索引/构建阶段失败，诊断注明失败阶段）、零匹配（请求的用例标识没有匹配或没有执行记录）、部分未执行（一个请求内请求的用例未全部执行）、插件能力缺失（插件不支持范围契约、结构化结果缺失或不可解析，诊断注明所用命令、参数与受检路径）。插件调用失败（非零退出、启动失败、结果不可解析）时给显式诊断，禁止静默改走主机 swift test 冒充执行（既有口径保留，并按类别落痕）。

##### SC-08 合回失败结论分类编译失败

- 对应规格：SPEC-08（编译失败分类）。
- 输入与操作：既有 V2 双要素清单 + 登记用例；范围执行装配为退出码 1、stderr 为英文构建错误（不含分类词，避免断言撞上装配文本）；loop 上报后 mergeback。
- 预期：合回被拦截且失败结论含「编译失败」分类。当前红灯点：结论只回显原始 stderr（2026-12-22 实测 reason 为 `error: Build input file cannot be found…`，无分类）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testMergebackClassifiesBuildFailure

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testMergebackClassifiesBuildFailure"}
```

##### SC-09 合回失败结论分类断言失败

- 对应规格：SPEC-08（断言失败分类）。
- 输入与操作：既有 V2 双要素清单 + 登记用例；范围执行装配为退出码 1 + ✘ 执行记录（记录文案不含分类词）；loop 上报后 mergeback。
- 预期：合回被拦截且失败结论含「断言失败」分类并点名登记用例。当前红灯点：结论只回显原始 ✘ 输出（2026-12-22 实测无「断言失败」分类）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testMergebackClassifiesAssertionFailure

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testMergebackClassifiesAssertionFailure"}
```

##### SC-10 插件拒绝范围契约分类能力缺失且不回退

- 对应规格：SPEC-08（插件能力缺失分类 + 禁止静默回退）。
- 输入与操作：既有 V2 双要素清单 + 登记用例；范围执行装配为已交付插件形态的范围参数拒绝（退出码 1、stderr 点名 --filter）；refine done。
- 预期：refine done 被拒、全程无裸 `swift test --filter` 回退调用、拒绝文案含「插件能力缺失」分类。当前红灯点：文案只有「可能零匹配或编译失败」猜测与插件原始 stderr（2026-12-22 实测无「插件能力缺失」措辞；不回退为既有护栏，断言先行保持）。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testRefineVerificationClassifiesPluginCapabilityMissing

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testRefineVerificationClassifiesPluginCapabilityMissing"}
```

### SPEC-09 上游契约依赖与两路径联调验收

规格原文：**上游契约依赖与两路径联调验收。** 已接入形态的范围入口参数与结构化结果契约以 atb-swift-lint REQ-20261222-001 的交付为准；开发阶段门禁：该上游合入并取得交付包后才派发本单实施。联调验收以真实插件版本覆盖两条路径：SwiftPM 路径（如 litenvi-swift 的 macos/ios 双 index 形态）与 Xcode 路径（如 cam-media-man 的 ios 测试任务，scheme、测试计划、destination 按项目配置路由），核对单方法、多用例、中文显示名关联与零匹配场景；合回后在 dev 上从实际看板入口（条目测试卡运行、确认重新核验、loop mergeback 全量）复验，并核对实际承载看板与收口的构建。

##### SC-10 已交付插件契约形态的可定位失败（与 SPEC-08 SC-10 为同一用例）

- 对应规格：SPEC-09（主分组 SPEC-08）。
- 输入与操作：同 SPEC-08 SC-10——该用例的范围参数拒绝输入取自已交付插件（atb-swift-lint dev b9b4f08）的真实契约形态（裸跑拒绝 `--filter`、范围入口为 `test <任务名> --only-testing <用例>`），是当前 dev 代码上可观测的契约相邻行为。
- 预期：ATB 对已交付插件契约形态的失败给出可定位诊断（本单落地前无「插件能力缺失」分类）。当前红灯点：同 SPEC-08 SC-10。
- 实际文件/方法：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testRefineVerificationClassifiesPluginCapabilityMissing

```code-ref-js
{"path": "scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs", "method": "testRefineVerificationClassifiesPluginCapabilityMissing"}
```

本规格的两路径真实联调验收没有专用红灯用例——联调依赖上游 atb-swift-lint REQ-20261222-001 合入交付后的真实插件版本（范围入口参数与结构化结果契约均未定案），本仓库无 Swift 工具链与真实插件，分析阶段无法登记可在当前 dev 代码有效执行的红灯用例；联调按本规格以真实项目现场验收（litenvi-swift 与 cam-media-man 现场，不得跨项目写文件），结论落 test-report.md。

## 场景登记

- SCEN-01 只声明 atb-swift-lint 依赖的项目（litenvi-swift / cam-media-man 现场）按已接入形态走插件范围入口，分析红灯核验不再整体跳过（对应：SPEC-01 SC-01、SC-02）
- SCEN-02 `.plugin` 声明 atb-lintest 的项目（atb-swift-lint 自身形态）保持已接入判定：SC-07 ～ SC-10 的夹具沿用既有 V2 双要素清单命中，判定扩展不改变其路由（对应：SPEC-07 SC-07；SPEC-08 SC-08、SC-09、SC-10）
- SCEN-03 litenvi-swift 依赖不再是判定要素：不声明 atb-swift-lint、不声明 `.plugin` 的项目（含只声明 litenvi-swift 的夹具）保持 V1 与核验跳过等既有行为（对应：SPEC-01，既有护栏承接）
- SCEN-04 依赖名仅出现在注释或字符串不参与判定；清单无法读取或解析按 V1 回退并注明原因（对应：SPEC-01，既有护栏承接——REQ-20261216-012 SC-01 变体④⑤）
- SCEN-05 重新核验零匹配不得按通过写回（对应：SPEC-04 SC-05）
- SCEN-06 全量失败显式重跑逐方法范围执行（对应：SPEC-05 SC-06）
- SCEN-07 退出码 0 但无登记用例执行证据（轮次汇总 / 部分未执行）不得放行合回（对应：SPEC-07 SC-07）
- SCEN-08 编译失败、断言失败、插件能力缺失在结论中显式分类且可定位（对应：SPEC-08 SC-08、SC-09、SC-10）
- SCEN-09 插件调用失败不静默回退主机 swift test（对应：SPEC-08 SC-10）

## 未覆盖范围

- UC-01 用例标识与结构化结果的线上形态（`--filter` 实参形式、结构化结果字段、xctestrun 路径 Swift Testing 用例标识）：上游 atb-swift-lint REQ-20261222-001 提交中、契约未定案；红灯用例在外部命令边界装配响应，按本单约定的「目标.类型链/方法」字面量形态断言（处置：UC-01）（结论：做——转 SPEC-09；上游合入后按实际契约映射并同步修订用例断言与设计文档，映射不一致时以契约为准）
- UC-02 真实插件版本的两路径联调（SwiftPM 双 index 与 Xcode scheme / 测试计划 / destination）、中文显示名关联的真实输出核对（处置：UC-01 同源）（结论：做——转 SPEC-09 联调验收；cam-media-man 的 Xcode 构建以其 BUG-20261222-002 修复为前提，联调记录注明插件版本与构建身份）
- UC-03 覆盖率与定时测试、发布前验证入口的已接入形态路由：这三类入口在本单只随判定扩展间接生效（命令选择同源 `i_swiftModeOf` / `i_swiftFullCommandOf`），未单独立规格与用例；REQ-20261216-012 的既有用例承接其回归（处置：UC-03）（结论：不单独立规格——判定收口单点路由，既有回归足够）
