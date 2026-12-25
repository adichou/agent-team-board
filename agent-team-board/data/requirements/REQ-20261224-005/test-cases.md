# 测试用例 — REQ-20261224-005 Swift 合回复验合并筛选调用以复用索引构建

## 用例统计

- **登记红灯用例 7 个**（SC-01 ～ SC-07，2026-12-24 已逐一真实执行并确认为有效断言红灯 ERR_ASSERTION）：SPEC-01 × 2（SC-01、SC-02，SC-01 关联 SPEC-02 / SPEC-04 / SPEC-05、SC-02 关联 SPEC-02）、SPEC-02 × 3（SC-03、SC-04、SC-07，SC-06 关联承载）、SPEC-03 × 2（SC-05、SC-06，SC-06 关联 SPEC-02）、SPEC-04 × 1（SC-01，与 SPEC-01 共用同一方法）、SPEC-05 × 1（SC-01，与 SPEC-01 共用同一方法——改造前后对照的现场联调记录无专用红灯用例，理由见该节）。开发未新增用例目标：全部转绿。
- **登记方式与语言口径**：本仓库是 Node 项目，根目录没有 Package.swift，本单待验证的行为是「ATB 合回验证对已接入 atb-lintest 项目登记 Swift 方法的批量调用装配、结构化结果消费与阻断留痕」，以驱动真实 ATB 入口的 Node 用例登记（`code-ref-js` 围栏）：模拟 Agent 经宿主终端工具完整执行 atb.mjs（loop next / claim / report / receipt / mergeback，合回前验证与合回后复验两阶段各执行一轮），Swift 清单与测试源码作为输入数据在内存世界装配；swift 在外部命令边界承接——批量调用（带 `--filter-result-json`）写结构化结果文件并回任务日志输出（插件从 `.xcresult` 取证、终端可无逐条通过行的现场形态，SC-07 按 litenvi-swift 实况装配），逐方法调用按 `--filter` 实参回 ✔ 记录；命令账本（argv、cwd）作批量形态与留痕观测面，结构化结果文件内容作逐方法证据观测面。
- **结构化结果夹具契约**：结果文件按最小消费夹具契约装配——JSON 数组，每条记录 `{ id, executed, passed, task, framework }`：`id` 为插件斜杠规范形态标识（`目标/类型链/方法`，与登记标识「目标.类型链/方法」按等价形态映射比对——首个点号 ↔ 斜杠），`task` / `framework` 仅作证据留痕展示（litenvi-swift 现场为 ios / swift-testing）；字段形态以受支持插件实际协议为准（README「待确认」），映射差异经交回分析修订夹具与断言，「逐方法证据来自本次调用的结构化结果」「记录缺失只对缺失方法报告」「点号 ↔ 斜杠形态映射比对」三条行为不随字段形态变化。
- **红灯的验证方式**：每例的预期在当前 dev 代码上不成立——修复前合回验证对登记 Swift 方法逐方法各发一条范围命令（每阶段 3 条 `["package","--disable-sandbox","atb-lintest","--filter",<标识>]`），从不携带 `--filter-result-json` 实参、不消费结构化结果文件（SC-01 ～ SC-07 实测账本均为逐方法形态，批量调用数为 0）；SC-03 / SC-04 / SC-06 的阻断断言在修复前也红（逐方法路径下夹具装配为全通过、合回放行 merged 1 !== 0）。执行命令：`node --test scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs`（单例加 `--test-name-pattern "^<用例名>$"`）；lint：`npm run lint`（0 错误 0 警告）。
- **涉及的测试文件与方法**：
  - `scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs`：testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall（SC-01，SPEC-01 / SPEC-04 / SPEC-05 共用）、testBatchCloseoutCarriesCrossTargetFiltersInOneCall（SC-02）、testBatchCloseoutBlocksWhenMethodMissingFromResult（SC-03）、testBatchCloseoutBlocksWhenResultFileMissing（SC-04）、testBatchCloseoutFallsBackPerMethodOnPluginRejection（SC-05）、testBatchCloseoutKeepsRealFailureWithoutCompatRerun（SC-06）、testBatchCloseoutMapsRegisteredIdsToSlashFormRecords（SC-07）。
- **用例影响与变更说明**（本单登记用例 7 个全部为本单新增；既有用例修订与不修改核查见下表，按被改动入口 `i_runCloseoutChecks` / `i_runCloseoutChecksAsync` 的 swift 组执行段反查全部驱动合回验证 Swift 路径的测试文件）：

| 用例（编号与来源） | 实际文件 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 |
| --- | --- | --- | --- | --- |
| REQ-20261222-003 SC-02「合回验证对 atb-swift-lint 依赖项目走插件范围入口」 | `scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testMergebackRoutesPluginEntryForLintestDependency | SPEC-01 批量调用形态 | 两阶段范围调用从「逐方法一条、实参恰为四段」变为「一次批量调用、尾部带 `--filter-result-json <路径>`」；原 `assert.deepEqual` 逐字节实参断言失效；桩不写结果文件时按新口径无可信证据、合回被阻断 | 已修订：文件内 `f_installSwift` 增加批量调用分支（batch 槽优先、静态 range 槽原样回放、函数型 range 槽不认作批量槽、缺省写全通过结果文件）；SC-02 断言改为「两阶段各一次调用、前五段实参 + 结果文件实参位于运行记录目录」（回调名与登记引用不变；修订后当前 dev 上红灯，随本单开发转绿，红灯点已实测为缺结果文件实参） |
| BUG-20261223-005「CLI 合回识别长输出末尾的登记方法」 | 同上文件 → testMergebackRecognizesLateSwiftEvidence | SPEC-01 / SPEC-02 | 批量调用下证据主源为结构化结果文件；原夹具经 `range` 槽只回长输出、不写结果文件，按新口径合回被阻断 | 已修订：该用例装配改经 `batch` 槽（写含登记标识的通过记录文件 + 保留长输出原文）；断言预期不变（修订后当前 dev 上保持绿灯，已实测 8 例中 7 绿 1 红、红灯仅 SC-02） |
| REQ-20261222-003 SC-07 / SC-08 / SC-09（汇总不冒充证据 / 编译失败 / 断言失败分类） | 同上文件 → testMergebackRejectsSummaryOnlyEvidence / testMergebackClassifiesBuildFailure / testMergebackClassifiesAssertionFailure | SPEC-02 异常留痕词形 | 三例输入均为退出码 0 无记录（SC-07）或非零退出（SC-08 / SC-09）；批量路径下「零匹配（结构化结果缺失）」「编译失败」「断言失败」词形与 merged 0 预期保持；`f_installSwift` 批量分支对静态 `range` 槽响应原样回放（不写文件），阻断形态不变 | 不受影响，不修改；核查依据：三例断言均为「合回被拦截 + 分类词形」，SPEC-02 的阻断与词形口径与其兼容（已实测三例保持绿灯） |
| REQ-20261216-012 SC-03 变体①「V2 合回验证按受检工作区模式路由」 | `scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` → testMergebackVerificationUsesModeEntry | SPEC-01 / SPEC-02 | V2 变体合回验证经批量调用后需结构化证据；原 `f_installSwift` 无结果文件写出，按新口径合回被阻断 | 已修订：文件内 `f_installSwift` 增加批量调用分支（缺省写全通过结果文件；该文件无 `range` 键，批量分支恒走缺省）；断言预期不变（批量分支对当前 dev 的逐方法调用路径无行为影响，已实测 4/4 保持绿灯） |
| REQ-20261222-003 SC-01 / SC-10（分析红灯核验）、SC-06（全量失败重跑）；REQ-20261216-012 SC-01 / SC-02 / SC-04 | `lintest-range` / `swift-mode-routing` 各文件 | 不在本单范围（refine 核验、batch.mjs 重跑入口粒度不变） | — | 不受影响，不修改；核查依据：分析红灯核验与失败复跑仍为逐方法入口，本单只改合回验证三阶段的执行段（已实测两文件其余用例保持绿灯） |
| Swift 栈其余合回世界（`swift-stack` / `swift-filter` / `swift-manifest` / `swift-display-name-file` / `swift-display-name-async` / `swift-parameterized-output`） | 各自文件 | V1 形态清单（仅声明 litenvi-swift，无 atb-swift-lint / `.plugin`） | V1 逐方法形态不变 | 不受影响，不修改；核查依据：SPEC-01 明确 V1 不在合并范围（开发复跑全绿） |
| BUG-20261221-011 SC-05「全量失败重跑实参带 suite 链」（分析影响表原判「不受影响」） | `scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` → testBatchRerunUsesSuiteChain | SPEC-01 批量调用形态（开发阶段实测发现：该用例世界为 `f_MANIFEST_V2` 双要素清单且经合回验证装配基线，分析反查时按「V1 清单」归档有误） | V2 清单世界的合回基线经批量调用后需结构化证据；原 `f_installSwift` 无批量分支、不写结果文件，按新口径合回被阻断（merged 0），用例自身关注的重跑实参断言不受影响 | 已修订：文件内 `f_installSwift` 增加批量调用分支（缺省按请求写全通过结果文件并回任务日志输出；重跑路径仍走逐方法槽位）；断言预期不变（开发实测 7/7 保持绿灯） |
| 无 Swift 登记用例的合回世界（`js-loader-closeout`、`mergeback-env-atbdir` ×2、`autoplan-doc-commit`、`case-registration`）与清理复验系列（`worktree-cleanup` 等，无 V2 清单）、手动运行 / 确认重新核验 / 发布全量 / 模式判定入口（`lintest-manual-run`、`case-run-swift`、`lintest-confirm-reverify`、`swift-confirm-reverify`、`swift-release-maintest`、`xcodeproj-litenvi`） | 各自文件 | 不经合回验证 Swift 执行段或不涉及 Swift | — | 不受影响，不修改；核查依据：按被改动入口反查调用痕迹，均不落在 `i_runCloseoutChecks` 两体的 swift 组 |

## 具体用例

### SPEC-01 合回复验批量合并调用（同一阶段一次插件调用）

规格原文：**合回复验批量合并调用（同一阶段一次插件调用）。** 已接入 atb-lintest（V2）项目在合回前验证、合回后复验与清理复验中，把同一验证阶段内同受检目录、同受检提交的全部登记 Swift 方法合并为一次插件范围调用：`swift package --disable-sandbox atb-lintest --filter <标识1> --filter <标识2> … --filter-result-json <本次调用的独立结果文件>`。用例标识沿用既有「目标.类型链/方法」字面量规则（`i_swiftFilterArg` 口径不变，不同测试目标的同名方法不合并混淆）；同一标识重复登记时稳定去重、保留其登记记录；每次调用的结果文件保存在该次验证的运行记录目录内（与命令账本同源留痕）。V1 形态（非 SwiftPM 或未接入插件）保持逐方法既有形态，不在本单合并范围。

##### SC-01 合回前后两阶段各合并为一次批量调用并凭结构化结果放行

- 对应规格：SPEC-01（主分组）、SPEC-02（凭结构化结果放行同一用例承载）、SPEC-04（两阶段隔离取证）、SPEC-05（账本留痕）。
- 输入与操作：atb-swift-lint 依赖形态清单 + struct ConfigTests 三条 @Test 方法（first / second / third）并登记引用；批量槽缺省写全通过结果文件、终端回任务日志输出（无逐条通过行）；loop 上报（工作区条目登记引用）后 loop mergeback。
- 预期：两阶段各恰好一次批量调用（携带全部三条登记标识的 `--filter` 实参与一个 `--filter-result-json` 实参，路径在运行记录目录内）；结果文件三条记录与请求一一对应且全为通过；终端无逐条通过行仍放行合回；账本留存两阶段批量调用条目（root 覆盖两个执行目录、revision 为受检提交）。当前红灯点：修复前两阶段各逐方法 3 条命令、从不带结果文件实参（2026-12-24 实测批量调用数 0 !== 2）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall"}
```

##### SC-02 跨测试目标方法并入同一次批量调用并按标识绑定任务

- 对应规格：SPEC-01（主分组；关联 SPEC-02 逐方法任务绑定留痕）。
- 输入与操作：两个测试目标（ConfigTests 与 LiteUITests/PickerTests，模拟 macOS 与 iOS 形态）各登记方法（first / second / pick）；批量槽缺省写带 task 标注的全通过结果文件；loop 上报后 mergeback。
- 预期：两阶段各一次批量调用且每次同时携带两个目标的三个标识（不按目标拆调用）；结果文件三条记录与请求一一对应（斜杠规范形态）、pick 记录 task 为 ios、ConfigTests 两条为 macos；合回放行。当前红灯点：修复前按目标逐方法拆成每阶段 3 条命令、无批量调用（2026-12-24 实测批量调用数 0 !== 2）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutCarriesCrossTargetFiltersInOneCall

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutCarriesCrossTargetFiltersInOneCall"}
```

### SPEC-02 按结构化结果逐方法核对，总体成功才收口

规格原文：**按结构化结果逐方法核对，总体成功才收口。** 批量调用结束后，按本次调用的结构化结果文件逐条核对登记标识（登记标识为「目标.类型链/方法」点号形态、结果记录标识为「目标/类型链/方法」斜杠规范形态，按等价形态映射比对）：每条登记方法在本次调用的结果中有唯一对应记录且为通过，才算该方法通过——插件从 `.xcresult` 取证写入结构化结果后，即使终端输出没有该方法的 Swift Testing 逐条通过行，也按结构化结果确认执行并通过，不再按输出补记零匹配（实况误判形态）；任一方法记录缺失（零匹配 / 未执行）、执行失败（✘ 记录、记录为失败或非零退出）、标识歧义（同标识多条记录或返回与请求不符）即该方法无可信通过证据，整体阻断合回——不因其他方法通过而放行。失败结论逐方法点名，只对缺失 / 失败的方法报告无执行证据，通过方法保留通过证据；结论注明所用命令并保留原始命令输出与退出码；结果文件缺失、损坏或与请求不符时，各登记方法按「未执行（结构化结果缺失 / 损坏 / 与请求不符）」给无可信证据结论（输出同时无用例记录时按既有零匹配词形归类），与真正的执行失败分别留痕。

##### SC-03 记录缺失只对缺失方法报告无执行证据并阻断合回

- 对应规格：SPEC-02（部分未执行整体阻断、通过方法证据保留；即「iOS 执行证据误判回归」反例一）。
- 输入与操作：struct ConfigTests 三条登记方法；批量槽写两条通过记录（third 缺失）、回任务日志、退出码 0；逐方法槽回 ✔ 记录（修复前逐方法路径下三条全通过，作对照）；loop 上报后 mergeback。
- 预期：存在携带全部三条标识的批量调用；合回被拦截（merged 0）；失败结论点名缺失方法 third 并注明未执行 / 零匹配类词形；结果文件保留两条通过记录。当前红灯点：修复前从不发起批量调用、且逐方法路径下三条全通过放行 merged 1（2026-12-24 实测）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutBlocksWhenMethodMissingFromResult

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutBlocksWhenMethodMissingFromResult"}
```

##### SC-04 结果文件缺失无可信证据阻断且不回退逐方法

- 对应规格：SPEC-02（结果文件缺失 = 无可信证据，与执行失败分别留痕；关联 SPEC-03 不回退）。
- 输入与操作：struct ConfigTests 三条登记方法；批量槽只回任务日志与退出码 0、不写结果文件；逐方法槽回 ✔ 记录（修复前对照形态）；loop 上报后 mergeback。
- 预期：存在批量调用；合回被拦截（merged 0）；失败结论注明结构化结果缺失与未执行 / 零匹配类词形；全程无逐方法回退调用。当前红灯点：修复前从不发起批量调用、逐方法路径全通过放行 merged 1（2026-12-24 实测）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutBlocksWhenResultFileMissing

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutBlocksWhenResultFileMissing"}
```

##### SC-07 litenvi-swift iOS 实况凭结构化结果放行且零匹配为 0

- 对应规格：SPEC-02（点号 ↔ 斜杠形态映射比对 + 终端无逐条通过行凭结构化结果放行；实况锚见下「iOS 执行证据误判回归」）。
- 输入与操作：litenvi-swift 清单形态（单一测试 target、path 为 Tests）+ Tests/LiteUITests/ 下 struct LiteFolderPickerTests 两条 @Test 方法（testLaunchFolderSelectionPathsRestoresOriginalPicker / testLaunchForwardsAppDelegateCallbacksOnlyWhileHosted）并登记点号形态引用；批量槽写两条斜杠规范形态通过记录（task ios、framework swift-testing）、终端只回筛选结果行与「4 条测试通过」汇总、退出码 0；loop 上报后 mergeback。
- 预期：两阶段各恰好一次批量调用、携带两条点号形态登记标识；结果文件两条记录与请求按形态映射一一对应；合回放行（merged 1）且账本无零匹配补记条目。当前红灯点：修复前从不发起批量调用、按输出逐方法核对在该形态下必然补记零匹配（2026-12-24 实测批量调用数 0 !== 2）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutMapsRegisteredIdsToSlashFormRecords

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutMapsRegisteredIdsToSlashFormRecords"}
```

##### SC-06 批量下真实断言失败保留失败且不自动重跑（与 SPEC-03 SC-06 为同一用例）

- 对应规格：SPEC-02（记录为失败 → 该方法无可信通过证据、整体阻断；主分组 SPEC-03；即「iOS 执行证据误判回归」反例二）。
- 输入与操作：同 SPEC-03 SC-06——结构化记录为失败 + ✘ 输出 + 退出码 1 的输入同时验证本规格「执行失败 → 无可信通过证据 → 阻断、保留插件报告的实际失败及原因」与结论分类。
- 预期：合回被拦截、失败结论分类断言失败并点名 third。当前红灯点：修复前从不发起批量调用、逐方法路径全通过放行（2026-12-24 实测）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutKeepsRealFailureWithoutCompatRerun

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutKeepsRealFailureWithoutCompatRerun"}
```

### SPEC-03 旧插件兼容回退与留痕

规格原文：**旧插件兼容回退与留痕。** 插件明确拒绝批量筛选或结构化结果参数（输出呈既有「插件能力缺失」形态，如 Unknown option / unexpected argument 点名相关参数，可确认为旧版本能力不足）时，回退到既有逐方法路径：每条登记方法一条范围命令、按命令输出核对执行证据（既有口径不变）。回退原因与被拒调用原文随命令账本与验证报告留痕；实际用例失败（✘ 记录、非零退出且无能力缺失形态）不得解释成版本不兼容，不得自动重跑。

##### SC-05 旧插件拒绝批量参数回退逐方法路径并留痕

- 对应规格：SPEC-03（回退路径与留痕）。
- 输入与操作：struct ConfigTests 三条登记方法；批量槽回「Unknown option --filter-result-json」参数拒绝（退出码 1）、逐方法槽回 ✔ 记录；loop 上报后 mergeback。
- 预期：两阶段各先发起一次批量调用再回退；回退对三条登记方法逐方法执行、标识齐备且合回放行（merged 1）；账本留有被拒批量调用条目（退出码 1、stderr 含 Unknown option 原文）。当前红灯点：修复前从不发起批量调用、无从回退与留痕（2026-12-24 实测批量调用数 0 !== 2）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutFallsBackPerMethodOnPluginRejection

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutFallsBackPerMethodOnPluginRejection"}
```

##### SC-06 批量下真实断言失败保留失败且不自动重跑

- 对应规格：SPEC-03（实际用例失败不解释成版本不兼容、不自动重跑；关联 SPEC-02 执行失败阻断）。
- 输入与操作：struct ConfigTests 三条登记方法；批量槽写两条通过 + 一条失败（third）记录、回 ✘ 输出与退出码 1（输出不含能力缺失词形）；逐方法槽回 ✔ 记录（修复前对照形态）；loop 上报后 mergeback。
- 预期：存在批量调用；合回被拦截（merged 0）；失败结论分类断言失败并点名 third；无逐方法回退重跑调用；结果文件保留两条通过记录与一条失败记录。当前红灯点：修复前从不发起批量调用、逐方法路径全通过放行 merged 1（2026-12-24 实测）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutKeepsRealFailureWithoutCompatRerun

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutKeepsRealFailureWithoutCompatRerun"}
```

### SPEC-04 阶段与提交隔离取证

规格原文：**阶段与提交隔离取证。** 合回前验证（条目工作区）、合回后复验与清理复验（dev 检出）按各自实际受检目录与受检提交分别批量取证：每个验证阶段一次批量调用、一份独立结果文件；任何阶段的结果文件与执行证据不跨阶段、不跨提交复用。失败复验入口（重试收口、在当前 dev 上重新复验）复用同一分组与批量逻辑，按当前受检提交重新取证。

##### SC-01 两阶段各自批量调用并分别留痕（与 SPEC-01 SC-01 为同一用例）

- 对应规格：SPEC-04（主分组 SPEC-01）。
- 输入与操作：同 SPEC-01 SC-01——合回前验证（工作区）与合回后复验（dev 检出）正是本规格的两个阶段入口，两阶段调用数、各自结果文件与账本 root / revision 断言即本规格的验证；清理复验与失败复验复用同一执行体（同受检提交重新取证的口径随执行体一致生效，不另行登记用例，见未覆盖范围 UC-02）。
- 预期：两阶段各一次批量调用、各自独立结果文件，账本 root 覆盖两个执行目录、revision 为各自受检提交。当前红灯点：同 SPEC-01 SC-01（2026-12-24 实测）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall"}
```

### SPEC-05 运行记录保留完整证据与对照口径

规格原文：**运行记录保留完整证据与对照口径。** 每次批量调用的命令实参（含全部 `--filter` 与 `--filter-result-json` 路径）、工作目录、受检提交、完整输出与结果文件保存在运行记录（既有命令账本字段口径，随合并调用保留），逐方法结论可回查。改造前后插件启动次数、构建次数与墙钟时间对照，以及 litenvi-swift 两条 iOS `LiteFolderPickerTests` 的回归（插件从 `.xcresult` 取证、终端无逐条通过行的真实形态），在开发合回后于 litenvi-swift 现场以真实插件版本实测并记入本条目 test-report.md（本仓测试世界无 Swift 工具链与索引构建，无法自动化断言，见 test-cases.md 未覆盖范围 UC-01）。

##### SC-01 批量调用随命令账本留痕（与 SPEC-01 SC-01 为同一用例）

- 对应规格：SPEC-05（主分组 SPEC-01）。
- 输入与操作：同 SPEC-01 SC-01——账本条目的 root / revision / args（含全部 `--filter` 与结果文件路径）断言即本规格「保留原命令、工作目录、提交」的验证；逐方法结论经结果文件回查（SC-01 的记录一一对应断言）。
- 预期：批量调用条目随命令账本落盘、两阶段各自留痕。当前红灯点：同 SPEC-01 SC-01（2026-12-24 实测）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` → testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs", "method": "testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall"}
```

本规格的「改造前后插件启动次数、构建次数及墙钟时间对照」没有专用红灯用例——对照依赖真实 Swift 工具链与索引构建耗时，本仓库测试世界无法构造，分析阶段无法登记可在当前 dev 代码有效执行的红灯用例；对照按本规格在 litenvi-swift 现场以真实插件版本实测（不得跨项目写文件），结论落本条目 test-report.md（处置：UC-01）。litenvi-swift 两条 iOS `LiteFolderPickerTests` 的形态回归已由 SC-07 以实况装配的 Node 用例登记（真实插件版本下的现场复核仍随 UC-01 落 test-report）。

## 验证样例（条目创建登记）

同一阶段登记三条用例时，示意命令为：

```bash
swift package --disable-sandbox atb-lintest \
  --filter 'ConfigTests/first' \
  --filter 'ConfigTests/second' \
  --filter 'LiteUITests/PickerTests/pick' \
  --filter-result-json /path/to/this-run-result.json
```

参数名和结果格式以受支持插件的实际协议为准。测试探针记录真实 argv、工作目录和调用次数。

| 场景 | 验收 | 登记用例 |
| --- | --- | --- |
| 同项目同提交的三条用例全部成功 | 一个阶段只启动一次插件。逐条记录三条成功证据。 | SC-01 |
| macOS 与 iOS 各有登记方法 | 同一调用交由插件路由，结果分别绑定正确任务。 | SC-02 |
| 部分失败、零匹配或未执行 | 报告具体标识并阻断合回，不因其他方法通过而放行。 | SC-03（缺记录）、SC-06（失败） |
| 返回文件缺失、损坏或与请求不符 | 无可信证据的条目不通过，保留原始命令错误。 | SC-04 |
| 旧插件明确不支持批量 | 回退到已有执行方式，记录原因，逐方法保留核验。 | SC-05 |
| 合回前后受检提交不同 | 分别执行与落账，同一份结果不跨提交使用。 | SC-01（两阶段隔离） |
| 在 litenvi-swift 回放受影响条目的范围 | 比较逐条调用与批量调用的插件启动次数、索引构建次数和耗时，核对覆盖集合一致。 | 未覆盖范围 UC-01（现场联调） |

## iOS 执行证据误判回归

实际来源为 litenvi-swift REQ-20261215-002 的合回前复验。两次命令均退出 0，插件逐用例输出均为 `passed`，旧核验仍各补记一次零匹配。

在同一次批量调用请求：

- `LiteUITests/LiteFolderPickerTests/testLaunchFolderSelectionPathsRestoresOriginalPicker`
- `LiteUITests/LiteFolderPickerTests/testLaunchForwardsAppDelegateCallbacksOnlyWhileHosted`

成功样例的插件输出只有筛选结果行和「4 条测试通过」汇总，没有 `✔ Test "显示名" passed` 逐条行。结果文件包含本次请求的两条 `passed` 记录，任务均为 `ios`，框架为 `swift-testing`。断言只启动一次插件，两条登记方法均通过，零匹配记录数为 0。补测登记标识使用 `LiteUITests.LiteFolderPickerTests/方法` 而结果使用斜杠规范形态的情况。

反例沿用相同汇总与退出码，结果文件只包含第一条有效通过记录。断言保留第一条通过，第二条因缺证据阻断合回。再以返回两条记录但第二条标为 `failed` 的样例，断言保留插件报告的实际失败及原因。

（用例映射：成功样例与形态映射补测由 SC-07 登记——登记标识为点号形态、结果记录为斜杠规范形态，按等价形态映射比对，断言两阶段各一次调用、两条方法均通过、账本零匹配记录数为 0；反例一（仅第一条记录）由 SC-03 登记——通过方法证据保留、缺失方法点名阻断；反例二（第二条标 failed）由 SC-06 登记——保留插件报告的实际失败及原因。本节原文为条目创建后人工登记的实况依据，SC-07 的夹具按本节输出形态装配。）

## 场景登记

- SCEN-01 同一验证阶段同项目同受检提交的登记 Swift 方法合并为一次批量调用，两阶段各自一次、各自独立结果文件（对应：SPEC-01 SC-01、SC-02；SPEC-04 SC-01）
- SCEN-02 跨测试目标（macOS 与 iOS 形态）方法并入同一次调用、任务路由由插件承担、结果按标识绑定任务（对应：SPEC-01 SC-02）
- SCEN-03 终端输出无逐条通过行（插件从 `.xcresult` 取证）时凭结构化结果确认执行并放行、不补记零匹配（对应：SPEC-02 SC-07；SPEC-01 SC-01）
- SCEN-04 登记标识点号形态与结果记录斜杠规范形态按等价形态映射比对（对应：SPEC-02 SC-07）
- SCEN-05 结构化结果记录缺失只对缺失方法报告无执行证据并阻断，通过方法证据保留（对应：SPEC-02 SC-03）
- SCEN-06 结果文件缺失、损坏或与请求不符时无可信证据阻断，与真正执行失败分别留痕，不据此回退（对应：SPEC-02 SC-04）
- SCEN-07 旧插件明确拒绝批量参数回退逐方法路径并留痕（对应：SPEC-03 SC-05）
- SCEN-08 实际用例失败保留失败并阻断，不解释成版本不兼容、不自动重跑（对应：SPEC-03 SC-06；SPEC-02 SC-06）
- SCEN-09 批量调用随命令账本保留原命令、工作目录、受检提交与逐方法证据（对应：SPEC-05 SC-01）
- SCEN-10 V1 形态（非 SwiftPM 或未接入插件）保持逐方法既有形态；分析红灯核验、手动单方法运行、全量失败复跑、确认重新核验入口粒度不变（对应：SPEC-01，既有护栏承接——REQ-20261222-003 与 REQ-20261216-012 的既有登记用例不受影响，核查依据见用例统计影响表）

## 未覆盖范围

- UC-01 改造前后插件启动次数、构建次数与墙钟时间对照，以及 litenvi-swift 现场以真实插件版本回放受影响条目范围（比较逐条调用与批量调用的启动次数、索引构建次数、耗时并核对覆盖集合一致）：依赖真实 Swift 工具链、索引构建与插件交付版本，本仓测试世界无法构造；按 SPEC-05 在 litenvi-swift 现场实测并记入 test-report.md（处置：UC-01）（结论：做——转 SPEC-05；开发合回后现场联调记录，不作为本仓自动化断言）
- UC-02 清理复验入口（worktree-cleanup 触发）与失败复验入口（重试收口、在当前 dev 上重新复验）的批量形态：与 loop mergeback 合回后复验共用同一执行体（`i_runCloseoutChecksAsync`），批量逻辑随执行体一致生效，不单独立规格与用例（处置：UC-02）（结论：不单独立规格——同一执行体，合回后复验的登记用例承接其回归；实参差异如有出现按 README「待确认」以实际受检提交分别取证口径为准）
- UC-03 结构化结果文件的字段形态（`--filter-result-json` 文件结构、字段名、任务 / 框架字段）：以受支持插件实际协议为准（README「待确认」）；红灯用例按最小消费夹具契约装配（id / executed / passed / task / framework），上游定案后映射如有出入经交回分析修订夹具与断言，三条核心行为（逐方法证据来自本次调用、记录缺失只对缺失方法报告、点号 ↔ 斜杠形态映射比对）不随字段形态变化（处置：UC-03）（结论：做——转 SPEC-02；逐方法核对消费结构化结果，映射差异走交回分析修订夹具与断言）
