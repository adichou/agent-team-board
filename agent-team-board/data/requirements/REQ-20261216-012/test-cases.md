# 测试用例 — REQ-20261216-012

## 用例统计

- **登记红灯用例 13 个**（上轮登记 11 个 + 本轮交回分析新增登记 2 个，均已逐一真实执行并确认为有效断言红灯 ERR_ASSERTION；实现落地后预期转绿）：SPEC-01 × 1（SC-01）、SPEC-02 × 1（SC-02）、SPEC-03 × 1（SC-03）、SPEC-04 × 1（SC-04）、SPEC-05 × 1（SC-05）、SPEC-06 × 1（SC-06）、SPEC-07 × 1（SC-07）、SPEC-09 × 5（SC-08 / SC-09 / SC-10 / SC-13 / SC-14）、SPEC-10 × 1（SC-11，与 SC-01 共用同一方法）。
- **开发阶段新增登记 1 个（写出即绿，不属红灯登记）**：SPEC-08 × 1（SC-12，发布前验证按 main 隔离工作树清单判定模式——SPEC-08 无独立红灯用例的理由见该条目豁免行，开发阶段随该入口补齐绿灯用例）。
- **护栏用例 2 个（不登记）**：`SC-GUARD-01 V1 项目手动运行保持 swift test`、`SC-GUARD-02 V1 项目确认重新核验保持 swift test`（当前为绿，作为 V1 行为回归护栏随文件执行）。
- **登记方式与语言口径**：本条目用例以 `code-ref-js` 围栏登记。原登记稿使用 `code-ref-swift` 指向拟实现的 Swift 夹具方法；完善阶段核对核验合同后改为 Node 用例登记——本仓库是 Node 项目，根目录没有 Package.swift，Swift 引用的核验命令（`swift test --filter`）在仓库根无法执行，code-ref-swift 登记在本仓库无法通过完善核验；本单待验证的行为是「ATB 的模式判定与命令路由」，以驱动真实 ATB 入口的 Node 用例承载，Swift 夹具作为用例的输入数据在内存世界装配（见 SPEC-10 的真实夹具验收口径）。
- **交回分析修订（2026-12-16，run run-20261216-200200-b1bc）**：开发侧交回 SC-07 末断言登记笔误——期望定时轮账本 status `'passed'`，与既有定时任务落账口径冲突：轮记录（`f_finishRun` 写入 `runtime/cron/runs.json`）通过态为 `'ok'`，`'passed'/'failed'` 只是轮内 stages 阶段记录的取值；SPEC-07 规格自身要求「按既有定时任务口径落账留痕」，既有用例（REQ-20261203-003 cron-coverage-duration）钉住 `'ok'`，看板也按 ok/failed 取运行结果样式。本轮修订：SC-07 末断言 `'passed'` → `'ok'`（`scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs` → testScheduledRunIssuesSwiftCommands），实现不动，登记引用块不变（领取时已有登记，不属本轮新登记红灯）。
- **交回分析修订（2026-12-17，run run-20261217-013016-933e，人工撤单重排）**：上轮开发上报后的收口提交在同步 dev 时冲突（dev 先合入了 REQ-20261216-009 的 TypeScript 测试支持与 BUG-20261215-019 的 Swift 覆盖率跳过说明），人工把条目退回已接受重排。本轮核查结论：① 工作区停放快照的合并大部分已解决且 TS 与 Swift 两条路径共存正常（本单 5 份测试文件 11 例 + REQ-20261216-009 的 TS 用例 5 例实测通过），但 `scripts/lib/case-coverage.mjs` 的合并方向错误——保留了 BUG-20261215-019 的「暂不支持」跳过分支（且其 `f_swiftSkipNotice` 定义在合并中丢失，触发 ReferenceError），把本单 SPEC-09 的 Swift 覆盖率通路整段遮蔽成死代码；该整合属开发阶段工作，解决方向已写入 design.md「合回整合指引」。② SPEC-09 的真实覆盖率通路取代 BUG-20261215-019 为同一入口引入的「暂不支持」跳过行为，其登记用例（SC-01 / SC-02）按被改入口反查确认受影响，本轮直接修订（显示名改为本单 SC-13 / SC-14，断言改为真实覆盖率报告；方法标识符沿用其登记引用，其条目文档引用不受影响）。停放快照里 `scripts/lib/worktree-verification.mjs` 的一行残留冲突标记（合并内容已完整，仅 `<<<<<<< HEAD` 标记行未删、文件无法加载）已在本轮恢复现场时移除，无行为改动。
- **涉及的测试文件与方法**：
  - `scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs`：testFulltestModeRequiresBothDependencies（SC-01 / SC-11）、testRefineVerificationUsesModeEntry（SC-02）、testMergebackVerificationUsesModeEntry（SC-05）、testBatchRerunUsesModeEntry（SC-06）。
  - `scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs`：testManualSwiftV2RunUsesRangeEntry（SC-03）、testItemCoverageUsesSwiftRunner（SC-08）、testCoverageRejectsMissingArtifacts（SC-09）、testItemCoverageV2UsesPluginCoverage（SC-10）、护栏 testManualSwiftV1RunKeepsSwiftTest（不登记）。
  - `scripts/tests/ui/tasks/swift-confirm-reverify-req-20261216-012.test.mjs`：testConfirmReverifyUsesModeEntry（SC-04）、护栏 testConfirmReverifyV1KeepsSwiftTest（不登记）。
  - `scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs`：testScheduledRunIssuesSwiftCommands（SC-07）。
  - `scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs`：testReleaseMainTestUsesSwiftMode（SC-12，开发阶段新增）。
  - `scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs`：testSwiftReviewSkipsCoverageWithoutError（SC-13）、testSwiftCoverageApiSkipsWithNotice（SC-14）——原 BUG-20261215-019 登记用例按 SPEC-09 修订（显示名与断言改按新行为，方法标识符沿用其条目登记引用）。
- **执行命令（限定范围）**：单例 `node --test --test-name-pattern "^<用例名>$" <文件>`（完善核验同口径）；lint：`npm run lint`。六份测试文件已通过仓库现行 ESLint（0 错误 0 警告）。
- **用例影响与变更说明**（按被改动入口反查调用它的既有测试文件）：

| 既有用例（编号与名称） | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行结果 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261215-002 SC-08 atb-lintest 包全量验证选 swift package 并真实留痕 | `scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs` → testFulltestUsesAtbLintestForSwiftPackage | SPEC-01 把 V2 判定收紧为「litenvi-swift 与 atb-lintest 两依赖齐备」 | 原夹具清单只有 atb-lintest 插件、无 litenvi-swift，新判定下该项目改按 V1 跑 swift test，原断言「执行 atb-lintest 全量」会失败 | **已修订**：夹具清单补声明 litenvi-swift 依赖（两依赖齐备 → V2），断言不变；修订后本轮单跑通过（当前实现按字面识别仍执行 atb-lintest，实现落地后判定结果一致） | 通过 |
| REQ-20261215-002 SC-01～SC-03（分析上报识别 code-ref-swift）、SC-05～SC-07（合回验证）、SC-09（普通包全量） | 同上文件各对应方法 | SPEC-01 / SPEC-02 / SPEC-05 | 各用例项目为 V1 形态（无 atb-lintest 或仅有 litenvi-swift），新判定对 V1 项目仍路由 swift test --filter / swift test | 不受影响，不修改；V1 回归由本单 SC-01 变体③④、SC-02 变体②、SC-03 变体②与两个护栏用例承接 | 未受影响（本轮未改动） |
| BUG-20261215-015 swift 过滤实参、BUG-20261215-017 清单目标名推导 | `scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs`、`swift-manifest-bug-20261215-017.test.mjs` | SPEC-02 范围实参沿「目标.方法」字面量约定 | 「目标.方法」字面量与目标推导口径在本单不变 | 不受影响：V1 过滤实参构造与目标名推导逻辑未列入本单改动 | 未受影响（本轮未改动） |
| BUG-20261215-018 Swift 卡单跑与整文件 | `scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs` 各方法 | SPEC-03 手动运行按模式路由 | 其夹具为普通 SwiftPM 包（V1），路由结果与原行为一致 | 不受影响；V1 回归由护栏 SC-GUARD-01 承接 | 未受影响（本轮未改动） |
| BUG-20261126-001 等覆盖率既有用例（Node 路径） | `scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs` 等 | SPEC-09 覆盖率接入 Swift | Node 覆盖率路径（code-ref-js → node --test --experimental-test-coverage）未改 | 不受影响 | 未受影响（本轮未改动） |
| 定时测试既有用例（JS 项目） | `scripts/tests/ui/tasks/cron-*.test.mjs` | SPEC-07 定时任务按模式执行 | 新分支只对项目根存在 Package.swift 的项目生效；既有用例项目无 Package.swift | 不受影响 | 未受影响（本轮未改动） |
| REQ-20261203-001 运行器选择 | `scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` | SPEC-03 | 运行器选择交互未改 | 不受影响 | 未受影响（本轮未改动） |
| BUG-20261215-019 SC-01 Swift 项目点「代码检视」不报错且覆盖率块给出暂不支持说明 | `scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` → testSwiftReviewSkipsCoverageWithoutError | SPEC-09 的真实 Swift 覆盖率通路取代该入口的「暂不支持」跳过说明（EXPECT-01 检视不报错、dev-changes 照常落盘的回归保留） | 原断言「coverage-report.md 含『暂不支持』」「覆盖率块显示说明」失效 | **已修订（本轮新增登记 SC-13）**：覆盖率预期改为「走 Swift V1 通路生成真实覆盖率报告（记录 swift test --enable-code-coverage 与登记用例）」，保留不报错与 node --test 零账本回归；方法标识符沿用原登记引用 | 红灯（合回整合完成前；见 design.md 整合指引） |
| BUG-20261215-019 SC-02 覆盖率生成接口对 Swift 项目返回跳过说明且不发起 Node 运行 | `scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` → testSwiftCoverageApiSkipsWithNotice | 同上（SPEC-09 取代跳过行为） | 原断言「200 + status 'skipped' + 原因含暂不支持」失效 | **已修订（本轮新增登记 SC-14）**：预期改为「200 + ok、V1 覆盖率命令在项目根发起、经 xcrun xccov 读同轮产物、报告记录真实命令与登记用例」，保留 node --test 零账本回归；方法标识符沿用原登记引用 | 红灯（合回整合完成前；见 design.md 整合指引） |
| REQ-20261216-009 TypeScript 用例（ts-cases） | `scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs` 各方法 | SPEC-10 语言兼容（dev 新增的 TS 测试路径与本单 Swift 路由共存于同一批入口文件） | TS 路径（ts-cases 运行器推导、.ts 用例单列一组）未列入本单改动 | 不受影响，不修改；核查依据：停放快照合并态实测该文件 5/5 通过（2026-12-17），TS 与 Swift 共存验证见 design.md | 通过 |

## 具体用例

### SPEC-01 从受检目录的 Package.swift 统一判定 Swift 执行模式

规格原文：**从受检目录的 Package.swift 统一判定 Swift 执行模式。** 清单同时声明 litenvi-swift 依赖和提供 atb-lintest 命令的插件依赖（覆盖 atb-swift-lint 提供该命令的形态，依赖支持本地路径与远端地址）时判为 Swift V2，其余 SwiftPM 项目判为 Swift V1；依赖名仅出现在注释或普通文本中不参与判定（判读剥离注释与字符串字面量）；清单存在但无法读取或解析时按 V1 继续执行，并在该次验证记录中注明「Package.swift 无法解析」及原因；判定在实际受检的目录进行（开发验证取条目工作区、合回后取 dev 检出、发布前取 main 隔离工作树），非 SwiftPM 项目（无 Package.swift）不适用本判定、沿用原执行路径。

##### SC-01 六种清单形态对照下全量验证按两依赖齐备判定

- 对应规格：SPEC-01。
- 输入与操作：六种项目变体（两依赖齐备 / 仅插件 / 仅 litenvi-swift / 名称仅注释 / 清单不可解析 / 无清单 JS 项目）各完成一次上报与合回，从批次全量验证入口观测实际命令。
- 预期：两依赖齐备恰一次 `swift package --disable-sandbox atb-lintest`（项目根）；仅插件、仅 litenvi-swift、仅注释均执行 `swift test`；清单不可解析按 `swift test` 执行且验证记录注明原因；JS 项目执行 `npm test` 且无 swift 调用。当前红灯点：仅插件项目被 atb-lintest 字面误判为 V2；清单不可解析无注明。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` → testFulltestModeRequiresBothDependencies

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs", "method": "testFulltestModeRequiresBothDependencies"}
```

### SPEC-02 需求完善红灯核验按模式执行

规格原文：**需求完善红灯核验按模式执行。** 登记 code-ref-swift 引用的条目在完善回执核验时，Swift V1 用 `swift test --filter 目标.方法`、Swift V2 用 `swift package --disable-sandbox atb-lintest --filter 目标.方法`（V2 范围参数形态沿用 swift test 的 `--filter` 字面量约定；若实际插件版本参数不同，实现按插件契约映射并在设计文档记录），逐方法真实执行并要求有效断言红灯（✘ 执行记录、退出码一致），零匹配与编译失败给出可定位诊断。

##### SC-02 V2 项目核验走插件范围入口、V1 保持 swift test、能力缺失可定位

- 对应规格：SPEC-02。
- 输入与操作：三个项目变体（V2 / V1 / V2 但插件拒绝范围参数）分别领取分析、登记同一 code-ref-swift 引用后 refine done。
- 预期：V2 核验经 `swift package --disable-sandbox atb-lintest --filter DemoTests.testExample` 执行；V1 保持 `swift test --filter DemoTests.testExample`；插件拒绝范围参数时 refine done 被拒且错误提及所用入口与参数。当前红灯点：V2 项目仍固定走 swift test；无插件入口诊断。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` → testRefineVerificationUsesModeEntry

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs", "method": "testRefineVerificationUsesModeEntry"}
```

### SPEC-03 看板手动运行按模式执行

规格原文：**看板手动运行按模式执行。** 条目测试卡的单方法运行与「运行整个文件」在 SwiftPM 项目按受检目录模式路由：V1 逐方法 `swift test --filter 目标.方法`，V2 逐方法 `swift package --disable-sandbox atb-lintest --filter 目标.方法`；整文件运行枚举文件内全部测试方法逐方法执行，命令、通过判定与执行记录核对口径两种模式一致。

##### SC-03 V2 项目测试卡单跑与整文件走插件范围入口

- 对应规格：SPEC-03。
- 输入与操作：两依赖齐备的清单、测试文件含 testSave / testDelete；经 /api/testing/case-run 单跑 testSave 后整文件运行。
- 预期：单跑与整文件的每次方法执行均为 `swift package --disable-sandbox atb-lintest --filter <目标.方法>`，在项目根执行，整文件恰好覆盖两个方法。当前红灯点：仍固定 swift test --filter。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs` → testManualSwiftV2RunUsesRangeEntry

```code-ref-js
{"path": "scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs", "method": "testManualSwiftV2RunUsesRangeEntry"}
```

### SPEC-04 待人工确认重新核验与确认并继续按模式执行本单涉及的测试

规格原文：**待人工确认重新核验与确认并继续按模式执行本单涉及的测试。** 挂起确认的测试复验对登记涉及的 Swift 用例按受检目录模式选择运行器（V1 `swift test --filter 目标`，V2 `swift package --disable-sandbox atb-lintest --filter 目标`），真实结果写回复核记录，失败保留可定位诊断。

##### SC-04 V2 项目确认重新核验走插件范围入口

- 对应规格：SPEC-04。
- 输入与操作：两依赖齐备的清单、涉及 Swift 测试文件以含单号消息入库；开发确认卡点「重新核验」，等待核验任务落定。
- 预期：核验测试通过，swift 调用为 `swift package --disable-sandbox atb-lintest --filter ExampleTests`，恰一次且在项目根。当前红灯点：仍固定 swift test --filter。
- 实际文件/方法：`scripts/tests/ui/tasks/swift-confirm-reverify-req-20261216-012.test.mjs` → testConfirmReverifyUsesModeEntry

```code-ref-js
{"path": "scripts/tests/ui/tasks/swift-confirm-reverify-req-20261216-012.test.mjs", "method": "testConfirmReverifyUsesModeEntry"}
```

### SPEC-05 合回前验证与合回后复验按实际受检工作区的模式执行

规格原文：**合回前验证与合回后复验按实际受检工作区的模式执行。** 合回前在条目工作区、合回后复验与清理复验在 dev 检出上，分别按该目录的 Package.swift 判定模式并执行登记的 Swift 用例（命令形态同 SPEC-02 的逐方法范围入口），受检目录与运行结论记入验证记录；真实失败或零匹配阻断对应步骤。

##### SC-05 合回验证按受检工作区模式路由

- 对应规格：SPEC-05。
- 输入与操作：V2 / V1 两变体各登记 Swift 引用并完成上报后 loop mergeback（合回前验证在工作区、合回后复验在 dev 检出，各执行一轮）。
- 预期：两变体合回成功；V2 变体的验证调用为 `swift package --disable-sandbox atb-lintest --filter DemoTests.testExample`，V1 变体保持 `swift test --filter DemoTests.testExample`。当前红灯点：V2 变体仍固定 swift test --filter。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` → testMergebackVerificationUsesModeEntry

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs", "method": "testMergebackVerificationUsesModeEntry"}
```

### SPEC-06 批次全量验证与失败显式重跑按模式执行

规格原文：**批次全量验证与失败显式重跑按模式执行。** 合回后的全量验证 V1 用 `swift test`、V2 用 `swift package --disable-sandbox atb-lintest`；首轮全量失败后解析 swift 输出中的 ✘ 用例行得到失败方法清单，显式重跑（`loop fulltest --rerun`）对每个失败方法经所用模式的范围入口逐方法执行（命令形态同 SPEC-02），重跑轮次、逐方法命令与结果记入全量测试记录与日志，重跑全部转通过按既有口径整轮通过并留痕，仍失败按真实退出码留痕失败。

##### SC-06 全量失败后显式重跑逐方法范围执行

- 对应规格：SPEC-06。
- 输入与操作：V2 项目全量首轮返回 ✘ testSave / ✘ testDelete（退出码 1），显式重跑的全量再次失败，带 --filter 的范围调用返回通过；完成合回后执行 loop fulltest --rerun。
- 预期：重跑对两个失败方法各发起一条 `swift package --disable-sandbox atb-lintest --filter <目标.方法>`，重跑转通过后整轮按真实结果留痕通过。当前红灯点：swift 输出不解析、重跑不发起逐方法执行。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` → testBatchRerunUsesModeEntry

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs", "method": "testBatchRerunUsesModeEntry"}
```

### SPEC-07 定时测试按模式执行 Swift 命令

规格原文：**定时测试按模式执行 Swift 命令。** 项目根存在 Package.swift 的项目创建并运行定时测试不再要求 package.json 的 lint/test:coverage 脚本：V1 先 `swift build` 做静态检查、通过后 `swift test --enable-code-coverage` 采集覆盖率，V2 直接 `swift package --disable-sandbox atb-lintest --enable-code-coverage` 完成检查与覆盖率测试；阶段结论、退出码与输出按既有定时任务口径落账留痕，失败仍走自动提 Bug 与重跑解析（重跑解析支持 swift 的 ✘ 用例行）。

##### SC-07 无 npm 脚本的 SwiftPM 项目定时测试按 V1 发起 swift 命令

- 对应规格：SPEC-07。
- 输入与操作：只声明 litenvi-swift 的清单、项目无 package.json；POST /api/cron-tasks 创建任务并触发一轮运行。
- 预期：创建成功（不再要求 npm 脚本）；运行发起 `swift build`（静态检查段）与 `swift test --enable-code-coverage`（覆盖率测试段），均在项目根；结论按真实退出码落账为通过（既有定时任务口径：通过轮账本 status 为 `'ok'`，`'passed'` 仅用于轮内阶段记录）。当前红灯点：创建被 409 拒绝（要求 npm 脚本）。
- 实际文件/方法：`scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs` → testScheduledRunIssuesSwiftCommands

```code-ref-js
{"path": "scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs", "method": "testScheduledRunIssuesSwiftCommands"}
```

### SPEC-08 发布前验证按 main 隔离工作树的清单判定模式

规格原文：**发布前验证按 main 隔离工作树的清单判定模式。** 发布流程在 main 隔离工作树执行全量验证时，按该工作树实际检出的 Package.swift 判定模式并执行对应的全量命令（同 SPEC-06 命令形态），非 SwiftPM 项目维持 package.json test 脚本路径不变。

豁免红灯专用用例：发布前验证没有独立的公开测试入口——`i_runMainTest` 属包内接口（测试只走公开与 t_ 接口），公开路径是完整发布流程（版本计划、二次确认、发布动作清单），装配整条发布链超出红灯用例的投入产出；其模式判定与命令构造与批次全量（SC-01）和定时任务（SC-07）共用同一实现，已被这两例覆盖；main 隔离工作树的判定与执行证据由开发阶段随该入口补一条写出即绿的用例（SC-12，经完整发布链驱动，不属本轮红灯登记）。

关联引用（与本规格共用同一模式判定实现，非专用红灯用例）：`scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` → testFulltestModeRequiresBothDependencies

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs", "method": "testFulltestModeRequiresBothDependencies"}
```

##### SC-12 发布前验证按 main 隔离工作树清单判定模式（开发阶段新增，写出即绿）

- 对应规格：SPEC-08。
- 输入与操作：项目同时携带 package.json 2.0.2 / 锁文件（npm 版本核对与打包路径不变）和两依赖齐备的 Package.swift，提交进 main、dev 指向同一提交；创建发布运行并直接启动，十三步动作清单真实执行；npm test 装配为通过（dev-test 步），swift 的 V2 全量命令装配为通过。
- 预期：发布成功；main-test 步运行记录按隔离工作树实际清单判 V2（mode 'v2'、command 'swift package --disable-sandbox atb-lintest'、status 'passed'）；swift 调用恰为该 V2 全量命令形态、在 .atb-main-test 隔离工作树执行，全程无 swift test（非 SwiftPM 项目维持 npm test 路径由既有发布用例回归承接）。
- 实际文件/方法：`scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs` → testReleaseMainTestUsesSwiftMode

```code-ref-js
{"path": "scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs", "method": "testReleaseMainTestUsesSwiftMode"}
```

### SPEC-09 条目覆盖率与一键测试报告接入 Swift

规格原文：**条目覆盖率与一键测试报告接入 Swift。** code-ref-swift 引用与 code-ref-js 一样参与覆盖率运行范围定位；SwiftPM 条目按受检模式发起覆盖率命令（SPEC-07 命令形态），V1 从同一轮产物（`.build` 下最新 .xcresult，经 `xcrun xccov view --report` 读取）、V2 从插件覆盖率输出取得覆盖率数据，报告记录真实执行命令、测试范围、用例统计与覆盖率结果，写回条目 coverage-report.md 并按既有通道留痕提交；产物缺失或覆盖率数据无法解析时该次运行以可定位错误结束（错误注明受检路径与原因），不生成通过记录。产物发现与解析的实现须在开发阶段对真实工具链核对（见「待确认」）。

##### SC-08 V1 条目覆盖率生成并读取同轮产物

- 对应规格：SPEC-09。
- 输入与操作：只声明 litenvi-swift 的清单、条目登记 Swift 引用；POST /api/testing/case-coverage；swift 覆盖率命令通过并在边界写入同轮 .build/demo.xcresult，xcrun xccov 回覆盖率表。
- 预期：覆盖率生成成功；按 V1 发起 `swift test --enable-code-coverage`（项目根）并经 xcrun xccov 读取产物；coverage-report.md 落盘且记录真实命令与登记用例。当前红灯点：接口 400「没有 code-ref-js 引用」。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs` → testItemCoverageUsesSwiftRunner

```code-ref-js
{"path": "scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs", "method": "testItemCoverageUsesSwiftRunner"}
```

##### SC-09 产物缺失时覆盖率以可定位错误结束

- 对应规格：SPEC-09。
- 输入与操作：同 SC-08 装配但覆盖率命令通过后不写产物；POST /api/testing/case-coverage。
- 预期：运行以错误结束且错误指明覆盖率产物；不生成 coverage-report.md（不产生通过记录）。当前红灯点：错误只提 code-ref-js，与产物无关。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs` → testCoverageRejectsMissingArtifacts

```code-ref-js
{"path": "scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs", "method": "testCoverageRejectsMissingArtifacts"}
```

##### SC-10 V2 项目覆盖率走插件覆盖率入口

- 对应规格：SPEC-09。
- 输入与操作：两依赖齐备的清单；POST /api/testing/case-coverage；插件覆盖率命令装配为通过。
- 预期：覆盖率生成成功；按 V2 发起 `swift package --disable-sandbox atb-lintest --enable-code-coverage`（项目根）且不再执行 swift test。当前红灯点：接口 400「没有 code-ref-js 引用」。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs` → testItemCoverageV2UsesPluginCoverage

```code-ref-js
{"path": "scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs", "method": "testItemCoverageV2UsesPluginCoverage"}
```

##### SC-13 Swift 项目点「代码检视」不报错且覆盖率块给出 Swift 覆盖率结果（本轮交回分析新增登记；原 BUG-20261215-019 SC-01 按 SPEC-09 修订）

- 对应规格：SPEC-09（取代关系与修订原因见统计节「交回分析修订（2026-12-17）」与用例影响表）。
- 输入与操作：只声明无关第三方依赖的 SwiftPM 清单（判 V1）、条目 test-cases.md 只有 code-ref-swift 卡；一笔含单号提交入库清单与测试文件修订；从真实页面切「开发中」档打开条目，点基本信息「代码检视」；V1 覆盖率命令装配为通过并写入同轮 .xcresult，xcrun xccov 回覆盖率表。
- 预期：检视全程无错误提示；dev-changes.md 照常落盘含关联提交；coverage-report.md 为真实 Swift 覆盖率报告（记录 `swift test --enable-code-coverage` 与登记用例 testRuns，不再停留「暂不支持」说明）；摘要区覆盖率块显示报告内容、不停留空态；node --test 账本零条。当前红灯点：case-coverage.mjs 仍保留被取代的跳过分支（合并方向错误，见 design.md 整合指引），覆盖率报告未生成。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` → testSwiftReviewSkipsCoverageWithoutError（方法标识符沿用 BUG-20261215-019 原登记引用，其条目文档引用不受影响）

```code-ref-js
{"path": "scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs", "method": "testSwiftReviewSkipsCoverageWithoutError"}
```

##### SC-14 覆盖率生成接口对 Swift 项目按 Swift 通路执行且不发起 Node 运行（本轮交回分析新增登记；原 BUG-20261215-019 SC-02 按 SPEC-09 修订）

- 对应规格：SPEC-09（取代关系与修订原因见统计节「交回分析修订（2026-12-17）」与用例影响表）。
- 输入与操作：同 SC-13 的 SwiftPM 夹具；POST /api/testing/case-coverage 直调接口；V1 覆盖率命令装配为通过并写入同轮产物，xcrun xccov 回覆盖率表。
- 预期：返回 200 且 ok（不再 400「没有 code-ref-js 引用」，也不再返回跳过说明）；V1 覆盖率命令 `swift test --enable-code-coverage` 在项目根发起并经 xcrun xccov 读取同轮产物；coverage-report.md 记录真实命令与登记用例；node --test 账本零条。当前红灯点：接口 400「f_swiftSkipNotice is not defined」（被取代的跳过分支残留，见 design.md 整合指引）。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` → testSwiftCoverageApiSkipsWithNotice（方法标识符沿用 BUG-20261215-019 原登记引用，其条目文档引用不受影响）

```code-ref-js
{"path": "scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs", "method": "testSwiftCoverageApiSkipsWithNotice"}
```

### SPEC-10 语言兼容与验收登记

规格原文：**语言兼容与验收登记。** JS 与 Python 的既有执行路径保持不变（Node 项目全量验证仍 npm test，确认复验 Python 仍按声明命令逐文件执行）；本条目自身的用例以 code-ref-js 围栏登记——本仓库根目录没有 Package.swift，code-ref-swift 引用的核验命令（swift test）无法在仓库根执行，故验收以驱动真实 ATB 入口的 Node 用例承载；开发阶段另以一个 V1 夹具项目和一个确实依赖 atb-lintest、litenvi-swift 的 V2 项目对各入口实际执行，核对命令、退出结果与覆盖率产物（SPEC-01 至 SPEC-09 的端到端验收）。

##### SC-11 JS 项目路径回归与登记口径

- 对应规格：SPEC-10。
- 输入与操作：与 SC-01 共用同一用例方法的「无 Package.swift 的 JS 项目」变体——完成上报与合回后观测全量验证命令。
- 预期：JS 项目全量验证执行 npm test、无 swift 调用、通过留痕（Node 项目行为不变）；Python 路径（确认复验声明命令逐文件执行）本单不触碰。本条目用例登记口径见上方统计节。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` → testFulltestModeRequiresBothDependencies（与 SC-01 同一方法，跨规格引用，统计只计一次）

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs", "method": "testFulltestModeRequiresBothDependencies"}
```

## 场景登记

- SCEN-01 只具备两种依赖之一的项目不得判 V2（仅插件 → swift test；仅 litenvi-swift → swift test）（对应：SPEC-01 SC-01）
- SCEN-02 依赖名仅出现在注释或同名文本时不参与判定（对应：SPEC-01 SC-01）
- SCEN-03 清单存在但无法读取或解析时按 V1 执行并在验证记录注明原因（对应：SPEC-01 SC-01）
- SCEN-04 V2 插件拒绝范围参数时核验失败且诊断可定位到入口与参数（对应：SPEC-02 SC-02）
- SCEN-05 整文件运行枚举文件内全部测试方法逐方法范围执行（对应：SPEC-03 SC-03）
- SCEN-06 全量失败后显式重跑对每个失败方法逐方法执行并留痕命令与结果（对应：SPEC-06 SC-06）
- SCEN-07 无 npm 脚本的 SwiftPM 项目定时任务可创建并按 V1 发起 swift 命令（对应：SPEC-07 SC-07）
- SCEN-08 覆盖率产物缺失时以可定位错误结束、不生成通过记录（对应：SPEC-09 SC-09）
- SCEN-09 无清单的 JS 项目全量验证维持 npm test（对应：SPEC-10 SC-11）
- SCEN-10 SPEC-09 落地后原「暂不支持」跳过行为取消：SwiftPM 条目覆盖率（检视入口与接口）走真实 Swift 覆盖率通路，BUG-20261215-019 的跳过说明用例按新行为修订、检视不报错回归保留（对应：SPEC-09 SC-13、SC-14）

## 未覆盖范围

- UC-01 V2 插件范围执行与覆盖率的真实参数契约、真实 Swift 工具链的产物格式与解析（.xcresult / xccov 输出）：本仓库根没有 Package.swift、也没有真实的 atb-swift-lint 插件，红灯用例在外部命令边界装配输出与产物，无法在本轮对真实工具链核对（处置：UC-01）（结论：做——转 SPEC-10；真实契约核对属 SPEC-10 的开发阶段端到端验收，按 README「待确认」对实际工具链与插件版本核对后补齐证据，参数契约与约定形态不一致时同步修订用例断言与设计文档）
