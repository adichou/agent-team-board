# 测试用例 — BUG-20261225-010 Swift 用例断言失败被误报为「编译失败（未进入用例执行）」

## 用例统计

- 总用例数：2，均为本单新行为的红灯用例（真实断言红灯，非加载错误 / 跳过 / 超时）。另有 1 项不回退预期（真编译失败仍报编译失败）由既有护栏用例守护，本单不登记（见「未覆盖范围」UC-01）。
- 各预期行为与用例：
  - EXPECT-01（已执行且断言失败：结论分类「断言失败」并带用例名与断言信息）→ SC-01，1 例。
  - EXPECT-02（摘要行构成执行记录：通过单跑不误报零匹配）→ SC-02，1 例。
  - 不回退（真编译失败仍报编译失败）→ 无新登记，护栏守护（UC-01）。
- 文件与方法：
  - `scripts/tests/bin/tasks/swift-digest-verdict-bug-20261225-010.test.mjs` — `testDigestAssertionFailureClassifiesAsAssertion`（SC-01）。
  - `scripts/tests/ui/requirements/swift-digest-card-run-bug-20261225-010.test.mjs` — `testCardRunRecognizesDigestPassRecord`（SC-02）。
- 装配与入口：SC-01 走 bin 分区——模拟 Agent 经宿主终端工具完整执行 `atb.mjs`（loop next / claim / report / receipt / loop mergeback），看板数据与项目文件落 lite 内存卷，Git 用真 Git，swift 在外部命令边界按场景装配（先按旧插件真实词形拒绝批量结构化实参回退逐方法路径，再装配 BUG-20261224-001 现场的真实输出与退出码，合回失败结论作分类观测面）；SC-02 走 ui 分区——真实页面与生产前后端（lite-board 装配 + `/api/testing/case-run` 真实路由，与页面「运行」按钮同一接口），swift 边界装配摘要行通过输出。
- 当前红绿结果：本单 2 例均为有效断言红灯（ERR_ASSERTION，退出码 1，无标准错误）。SC-01 红在「失败原因应分类断言失败：合回前验证失败：编译失败 1 条（索引/构建阶段失败（未进入用例执行））：LiteUITests.LiteFolderPickerTests/testLaunchFolderSelectionPathsRestoresOriginalPicker…」；SC-02 红在退出码 0 的摘要行通过输出被判 `passed:false`。修复后应转绿。
- 修复后实测（开发阶段，2026-12-25，工作区）：两例转绿（`node --test` 两文件 2 pass / 0 fail），用例正文与断言未改动；用例影响表回归 6 份 27 例全绿；SC-02 单跑循环 5 次全过、与同族文件并行 1 次通过。

### 用例影响及变更说明（按入口反查留档）

以共享识别入口 `i_swiftRangeExecuted` 与五类分类入口 `i_swiftRangeVerdict`（均在 `scripts/lib/stack-support/swift/lintest-info.mjs`）反查全部测试调用方，共五组，逐组列出「测试文件、用例、是否受影响」；本单为纯新增用例，不修订任何既有用例：

| 测试文件 | 用例（方法） | 是否受影响 | 核查依据与动作 |
| --- | --- | --- | --- |
| scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs | SC-01/02/06～SC-10 及混合失败等 9 例 | 不受影响 | 摘要行夹具全部在批量 + `--result-json` 分支且配结构化结果文件（退出码 0），结构化结果核对口径不变；SC-07（汇总不算执行证据）/ SC-08（真编译失败分类）/ SC-09（✘ 记录断言失败）/ SC-10（能力缺失不回退）的输入都不含「筛选用例 …」摘要行，识别新增形态不改变其判定。**保留**，已列回归命令核验（实测 9 例通过） |
| scripts/tests/ui/requirements/lintest-manual-run-req-20261222-003.test.mjs | SC-03（testManualCardRunRoutesPluginEntryForLintestDependency） | 不受影响 | 通过响应为原生 ✔ 行（`✔ Test testSave passed`），既有形态识别不受新增摘要行形态影响。**保留**（实测通过） |
| scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs | SC-01/SC-02（参数化汇总行确认） | 不受影响 | 展示名汇总行（`✔/✘ Test "展示名" …`）形态识别不变。**保留**（实测通过） |
| scripts/tests/bin/tasks/swift-closeout-bug-20261225-003.test.mjs | SC-01/SC-02（编译/断言失败原因带输出尾巴） | 不受影响 | 输入均为 V1 原生词形（文件前缀 error: 编译错误、✘ recorded an issue 断言记录），不含摘要行；本单不得改变其两例预期。**保留**（实测通过） |
| scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs、swift-batch-closeout-bug-20261225-001.test.mjs、swift-mode-routing-req-20261216-012.test.mjs、swift-suite-filter-bug-20261221-011.test.mjs | 批量调用 / 模式路由 / 链实参各例 | 不受影响 | 摘要行（digestLines）夹具全部配结构化结果文件且退出码 0，走结构化结果核对；摘要行识别不参与其通过判定。**保留**，回归命令覆盖前两份（后两份未受入口改动面影响，未列回归） |

无其他调用方（全仓检索 `i_swiftRangeExecuted`、`i_swiftRangeVerdict`、`筛选用例` 的测试引用仅上述文件）。

### 执行命令

- 本单关联用例：`node --test scripts/tests/bin/tasks/swift-digest-verdict-bug-20261225-010.test.mjs scripts/tests/ui/requirements/swift-digest-card-run-bug-20261225-010.test.mjs`
- 回归（修复后须全绿）：`node --test scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs scripts/tests/ui/requirements/lintest-manual-run-req-20261222-003.test.mjs scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs scripts/tests/bin/tasks/swift-closeout-bug-20261225-003.test.mjs`
- 静态检查：`npm run lint`

## 场景登记

- SCEN-01 iOS 摘要行形态的断言失败（BUG-20261224-001 现场输出形状）在合回入口被归类「断言失败」并带用例名与断言信息，不误报「编译失败（未进入用例执行）」（对应：EXPECT-01 SC-01）
- SCEN-02 摘要行通过记录（退出码 0）在条目测试卡单跑被判通过，不误报零匹配（对应：EXPECT-02 SC-02）
- SCEN-03 真编译失败（无用例执行记录 + 构建诊断词形）仍分类「编译失败」；插件能力缺失、汇总不算执行证据、结构化结果核对同口径（处置：UC-01）

## 未覆盖范围

- **UC-01 不回退属性（真编译失败仍报编译失败等）不在本单新增登记。** 已有护栏用例守护：`lintest-range-req-20261222-003.test.mjs` 的 `testMergebackClassifiesBuildFailure`（SC-08）、`testMergebackRejectsSummaryOnlyEvidence`（SC-07）、`testRefineVerificationClassifiesPluginCapabilityMissing`（SC-10）与混合失败用例。护栏用例不登记、不写进条目用例；已列回归命令核验（当前 9 例全绿），修复实现须保持其通过。（结论：既有护栏当前全绿且已列回归命令核验，本单不重复登记；修复实现须保持其通过）
- **UC-02 分析红灯核验路径（`refine-verification.mjs` `f_checkSwiftRed` 的独立行扫描）同源缺口不在本单修复。** 它自带「✔/✘ + 方法名」行扫描，不消费共享识别函数——摘要行形态项目的分析红灯核验会被误判（误报文案同为五类分类里的编译失败）。未发现实际发生的现场（litenvi-swift 现场走的是合回通路）；修复它需同时改红灯 / 绿灯行判定语义，超出本单已确认范围。（结论：不处理——未发现实际现场、修复面超出本单已确认的「失败原因分类」范围，不在本单改红灯核验的行判定；若后续出现摘要行形态项目的红灯核验误报现场，单独登记新条目修复）

## 具体用例

### EXPECT-01 已执行且断言失败：结论分类「断言失败」并带用例名与断言信息

完整规格文字（与 README 预期行为 EXPECT-01 一致）：插件范围执行输出里的「筛选用例 <请求标识> → …：failed（任务 …，显示名 …）」摘要行及随后缩进的「失败（assertion）：<断言信息>」行构成该用例的执行记录与失败证据；当请求的用例有这样的记录时（无论输出里有没有 ✔/✘ 逐条行），失败结论应分类「断言失败」，结论要点名该用例，并带上断言信息（如 `Caught error: .deliveryTimedOut(…)`），使排查可直接定位到断言本身。不得因 stderr 同时出现构建进度与「error: 测试任务 …」汇总行而归为「编译失败（索引/构建阶段失败（未进入用例执行））」。合回被拒、条目工作区保留等既有行为不变。

#### 正常流程

##### SC-01 摘要行形态的断言失败归类「断言失败」并带断言信息

- 对应预期行为：EXPECT-01（输入沿 BUG-20261224-001 合回现场留痕 0045.json 逐字复刻，噪声在前、关键信息在后）。
- 前置数据：atb-swift-lint 依赖形态（V2）SwiftPM 包，LiteUITests 目标含 struct LiteFolderPickerTests 的展示名用例 testLaunchFolderSelectionPathsRestoresOriginalPicker 并登记 code-ref-swift 引用；条目上报进入待合回。
- 真实入口操作：`atb loop mergeback --by merger --json`。swift 边界：批量调用（带 `--result-json`）按旧插件真实词形拒绝（`error: 新版配置使用 … --filter <用例标识>。（outcome=config-error）`）→ 回退逐方法路径；逐方法调用 `swift package --disable-sandbox atb-lintest --filter LiteUITests.LiteFolderPickerTests/testLaunch…` 装配为现场失败输出（退出码 1：stdout「筛选用例定性：assertion-failure」+「筛选用例 …：failed（任务 ios，…，显示名 …）」+「失败（assertion）：Caught error: .deliveryTimedOut(…)」等摘要行，stderr「Building for debugging… / Build complete! / error: 测试任务 ios：xcodebuild … 执行失败（65）」）。
- 预期：① 合回被拒（failed 为 1，基线，修复不得改变）；② 失败原因匹配「断言失败」——当前摘要行不被认作执行记录、stderr 双词形兜底误判为「编译失败 1 条（索引/构建阶段失败（未进入用例执行））」，断言红灯；③ 失败原因不含「编译失败」——同源红灯；④ 失败原因匹配断言信息 `deliveryTimedOut`——当前原因与输出尾巴（stderr 末 400 字符）均不含该断言信息（它在 stdout 的摘要行里），断言红灯；⑤ 失败原因点名登记用例（合同不回退）。独立观测：CLI 回执 `results[0].reason`。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-digest-verdict-bug-20261225-010.test.mjs",
  "method": "testDigestAssertionFailureClassifiesAsAssertion"
}
```

### EXPECT-02 摘要行构成执行记录：通过单跑不误报零匹配

完整规格文字（与 README 预期行为 EXPECT-02 一致）：「筛选用例 …：passed（…）」摘要行同样构成该用例的执行记录。条目测试卡单方法运行（页面「运行」按钮同一接口 `/api/testing/case-run`）在退出码 0 且输出只有摘要行通过记录时，应判通过，不得按「零匹配不假通过」报失败。该判定经共享执行记录识别（`scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftRangeExecuted`）实现，修复落在共享识别上，使走同一函数的使用点一并受益（合回零匹配拦截、全量重跑执行确认、单跑通过判定）；`i_swiftRangeVerdict` 的断言分支与五类分类经同一识别复用（EXPECT-01 的载体）。

#### 正常流程

##### SC-02 手动测试卡单跑认摘要行通过记录

- 对应预期行为：EXPECT-02（输出形态与 SC-01 现场同构、状态换为通过；插件 digestLines 真实格式，结构仿造自 FilterResultReport.swift 与失败现场留痕）。
- 前置数据：atb-swift-lint 依赖形态（V2）SwiftPM 包，LiteUITests 目标含 struct LiteFolderPickerTests 的展示名用例并登记 code-ref-swift 卡；看板打开该条目。
- 真实入口操作：`POST /api/testing/case-run`（页面「运行」同一接口）单跑登记方法；swift 边界装配为摘要行通过输出（退出码 0：stdout「筛选用例定性：passed」+「筛选用例 …：passed（任务 ios，…，显示名 …）」等，stderr 仅正常构建进度）。
- 预期：① 返回 `passed: true`——当前 `i_swiftRangeExecuted` 认不出摘要行、按「零匹配不假通过」判失败，断言红灯；② （基线）恰一次 swift 调用，argv 为插件范围入口字面量实参、cwd 为项目根。独立观测：HTTP 响应 JSON 与 swift 命令账本。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/swift-digest-card-run-bug-20261225-010.test.mjs",
  "method": "testCardRunRecognizesDigestPassRecord"
}
```
