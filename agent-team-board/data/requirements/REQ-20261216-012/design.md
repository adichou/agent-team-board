# 实现边界

现有入口清单及源码位置见 [REQ-20261216-002](../REQ-20261216-002/README.md#atb-测试场景清单)。各入口以实际执行目录的 SwiftPM 清单判定模式，然后按用例范围调用对应运行器。测试结果和覆盖率来自同一轮执行产物。

目前 `atb-lintest` 的正式全量命令拒绝 `--filter`、`--skip` 和 `--skip-build`。V2 的单用例、整文件、关联用例及失败复跑需要定义并验证插件提供的范围执行入口。实施时须核对可使用的插件版本及参数契约，保留全量与范围执行各自的语义。覆盖率产物须能关联到受检版本、运行和测试范围。

## 实施记录（开发阶段，dev-14）

### 统一判定与命令构造：scripts/lib/swift-mode.mjs（新增）

七类入口不再各自认字面，全部经 `i_swiftModeOf(受检目录)` 判定：

- 判定在实际受检的目录进行（开发验证取条目工作区、合回后取 dev 检出、发布前取 main 隔离工作树、其余取项目根）。
- **V2 判定 = 两依赖齐备**：`.package(` 声明实参里出现 litenvi-swift（远端 url 与本地 path 形态都覆盖）且 `.plugin(` 声明实参里出现 atb-lintest（覆盖 atb-swift-lint 提供命令的本地定义与外部引用形态）。只有其一、或名字只出现在注释与声明之外的文本里，都判 V1。
- 判读先做**注释与字符串的单趟扫描**（等长掩码、换行保留）：注释剥到空格，字符串内容在结构判读（括号配对、声明定位）里掩码、但在声明实参提取时保留原文——依赖名就在字符串里，必须读得到。实现要点：先剥注释再掩字符串会把依赖 url 里的 `//`（如 `https://example.com/...`）误当注释，因此必须一趟扫描同时判别两种状态。
- 清单读取失败或掩码后括号不配对：按 V1 继续执行，`note` 带上「Package.swift 无法解析」与原因，由调用方写进该次验证记录（批次全量随 fulltestRun 的 `modeNote` 与日志头留痕）。
- 命令构造（README 约定形态）：全量 V1 `swift test` / V2 `swift package --disable-sandbox atb-lintest`；范围执行在全量形态后接 `--filter <字面量>`；覆盖率 V1 `swift test --enable-code-coverage` / V2 `swift package --disable-sandbox atb-lintest --enable-code-coverage`。
- 附带 `i_parseSwiftFailures`（✘ Test <方法> recorded 行解析，兼容带引号形态；`✘ Test run with N tests failed` 汇总行不入清单）、`i_swiftRangeTargetOf`（清单恰声明一个测试 target 时重跑实参取「目标.方法」，否则退化为仅方法名）、`i_swiftRangeExecuted`（范围执行放行的已执行证据口径，见下）。

### 各入口接入

| 入口 | 源码 | 变化 |
| --- | --- | --- |
| 批次全量与显式重跑 | `batch.mjs` | 全量命令按模式选择；清单不可解析注明随 fulltestRun.modeNote 与日志头留痕；首轮 swift 全量失败解析 ✘ 行把失败方法存进留痕（swiftFailures）；`loop fulltest --rerun` 对 Swift 项目不再重复拉全量，改为对失败方法逐方法经所用模式范围入口执行（最多两轮，判定含零匹配防假通过），轮次 / 逐方法命令 / 结果追加进上一轮日志并随 rerun 子对象留痕 |
| 完善红灯核验 | `refine-verification.mjs` | Swift 引用按受检根模式路由范围入口；红灯诊断带所用命令文本（插件拒绝范围参数时可定位到入口与参数） |
| 手动运行（单跑 / 整文件） | `case-run.mjs` | 逐方法范围命令按项目根模式路由；通过判定两模式同一口径（退出码 + 已执行证据） |
| 确认重新核验 | `confirm-store.mjs` | Swift 涉及文件按可推导目标经模式路由的范围入口执行 |
| 合回前验证 / 合回后复验 | `worktree-verification.mjs` | 逐方法范围命令按**当时受检工作区**（工作区 / dev 检出）的模式路由；零匹配失败结论记录所用命令形态 |
| 定时测试 | `cron-tasks.mjs` | 项目根有 Package.swift 即可创建定时任务（不再要求 npm lint/test:coverage 脚本，创建检测 `i_cronTaskScriptGaps` 直接放行）；运行走 Swift 通路：V1 先 `swift build`（静态检查段）通过后 `swift test --enable-code-coverage`（全量测试段），V2 直接 `swift package --disable-sandbox atb-lintest --enable-code-coverage` 一次完成（静态检查段如实记 not-run、摘要注明，不伪造独立结论）；结论 / 退出码 / 输出按既有定时任务口径落账（通过 = status 'ok'，与 Node 项目一致）；失败解析 ✘ 行 → 归属与预期红灯排除 → 逐方法范围重跑（最多两轮）→ 按既有口径自动提 Bug（lint 段提单文案带实际命令标签） |
| 发布前验证 | `build-main-test.mjs` | main 引用上检出 Package.swift 的项目走 Swift 通路：在 main 隔离工作树按**实际检出的清单**判定模式并执行全量命令，不做 npm 依赖安装；模式（mode）、命令（command）与判定注明（modeNote）随结果留痕进 run.json mainTest；非 SwiftPM 项目 npm test 路径不变 |
| 条目覆盖率 / 一键测试报告 | `case-coverage.mjs` | code-ref-swift 与 code-ref-js 一样参与运行范围定位；SwiftPM 条目按受检模式发起覆盖率命令：V1 从 `.build` 下最新 `.xcresult`（文件 / 目录束都认，递归取修改时间最新）经 `xcrun xccov view --report` 读取，V2 取插件覆盖率输出；报告写 coverage-report.md（执行信息 / 测试范围 / 用例统计 / 覆盖率原文 / 标准错误），按既有通道留痕提交；命令失败、产物缺失、xccov 失败或输出为空都以可定位错误结束（注明命令、受检路径与原因），不写报告、不产生通过记录 |

### V2 已执行证据口径（对插件契约的先约形态）

范围执行的放行前提仍是「退出码 0 且确认方法已执行」：优先认方法级 ✔/✘ 记录（`i_swiftCaseExecuted`，两模式一致）；V2 插件范围执行在输出没有方法级记录时，认 `✔ Test run with N tests passed`（N ≥ 1）的轮次汇总为已执行证据——插件范围入口按 `--filter` 已把执行限定到登记方法，真实产物里方法级记录的格式待与实际插件版本核对（见下）。N = 0 仍判零匹配失败。V1 恒按方法级记录判定（REQ-20261215-002 的零匹配护栏不变）。

### 待确认项核对结论（开发阶段）

1. **V2 插件范围执行参数契约**：本单按 README 约定形态实现（`swift package --disable-sandbox atb-lintest --filter 目标.方法` / `--enable-code-coverage`）。本仓库内没有真实的 atb-swift-lint 插件可装（SPEC-10 端到端验收以夹具在命令边界装配），`--filter` 的真实参数契约仍待对实际插件版本核对；插件契约不同时，改动点集中在 swift-mode.mjs 的命令构造一处。插件拒绝范围参数时各入口的诊断均带所用命令、参数与受检路径（SC-02 变体③口径）。
2. **Swift 覆盖率产物发现与解析**：V1 产物发现按「`.build` 下最新 `.xcresult`」实现（递归、修改时间最新，文件与目录束都认）；解析经 `xcrun xccov view --report`，报告保留原文表格。V2 覆盖率数据取插件命令 stdout 原文留痕。两者对真实工具链的核对随 UC-01 遗留（本仓库根没有 Package.swift、无 swift 工具链夹具可真实构建，红灯用例在外部命令边界装配输出与产物）。
3. **定时任务 V1 静态检查命令**：按 README SPEC-07 约定用 `swift build` 承担静态检查段，未跳过构建段；如与用户预期不符（如应改 `swift build --build-tests` 或跳过），属一处命令构造调整。

### SC-07 遗留（已解决）

SC-07（testScheduledRunIssuesSwiftCommands）上一轮除末断言外全部通过。末断言原期望定时运行账本 `status === 'passed'`，与既有定时任务口径冲突：定时任务通过轮的账本状态是 `'ok'`（SPEC-07 自身要求「按既有定时任务口径落账留痕」；既有用例 cron-failure-attribution-bug-20261201-008 等钉住 'ok' 且本单影响表声明其不受影响；界面状态样式表也按 ok/failed 取值）。已按交回分析流程交回；分析轮（refine-28，run run-20261216-200200-b1bc）已把末断言修订为 `'ok'`（工作区未提交改动，仅断言字面量与注释，实现不动）。复工轮核对修订已生效：该文件单跑 1 例通过。

### 验证范围（litenvi v2：lint + 本单关联用例；复工轮 2026-12-16 复测）

- `npm run lint`：0 错误 0 警告（复工轮实跑 `eslint . --max-warnings 0`，退出码 0）。
- 本单登记用例：5 份测试文件 12 例方法（SC-01～SC-12 映射）+ 护栏 2 例全部通过——复工轮实跑 swift-scheduled-run（SC-07，1 例）、swift-mode-routing + swift-run-coverage + swift-confirm-reverify + swift-release-maintest（21 例）全绿。
- 开发新增：SPEC-08 写出即绿用例 SC-12（`scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs` → testReleaseMainTestUsesSwiftMode），已登记 test-cases.md；单跑循环 3 次全部通过，并与同族 `release-run-steps-req-20261215-004.test.mjs` 并行跑通过。
- 受影响既有用例回归：swift-stack-req-20261215-002（9）、case-run-swift-bug-20261215-018（6）、swift-filter-bug-20261215-015 + swift-manifest-bug-20261215-017（8）、test-runner-selection-req-20261203-001 + cron-create-script-setup-req-20261214-003（22）、cron-* 全族（234）、case-count-consistency-bug-20261126-001（6）、ui/build 全目录（39）——全部通过。

## 交回分析修订与合回整合指引（2026-12-17，refine-7，run run-20261217-013016-933e）

条目由人工撤单重排退回已接受：上一轮（dev-25）上报后，收口提交在同步 dev 时冲突——dev 在此期间合入了 REQ-20261216-009（TypeScript 测试支持）与 BUG-20261215-019（Swift 条目覆盖率「暂不支持」跳过说明），两者与本单改动落进同一批入口文件（`case-coverage.mjs`、`case-run.mjs`、`worktree-verification.mjs`）。停放快照把合并状态以 `chore: 停放工作区现场` 提交留存（d9ec5cd88）。本轮核查结论与开发复工要做的整合工作如下。

### 工作区现状（本轮已核并恢复）

- 停放快照的合并**大部分已正确解决**：`case-run.mjs`（手动运行）与本单 Swift 路由、dev 的 TS 运行器推导共存无冲突；`worktree-verification.mjs` 两侧内容（本单模式路由 + dev 的 tsFiles 分组）已完整合入，仅第 7 行残留一个未删除的 `<<<<<<< HEAD` 标记行导致文件无法加载——本轮恢复现场时已移除该标记行（`node --check` 通过，无行为改动）。
- **`case-coverage.mjs` 的合并方向错误（复工必须修正）**：当前文件同时保留 BUG-20261215-019 的跳过分支（`if (fs.existsSync(path.join(root, 'Package.swift')))` → 写「暂不支持」说明 → 返回 skipped，位于 `i_runCoverage` 开头）与本单的 Swift 覆盖率通路（`i_swiftModeOf(root)` → `f_runSwiftCoverage`，在后），跳过分支在前把 SPEC-09 的实现整段遮蔽成死代码；且跳过分支调用的 `f_swiftSkipNotice` 定义在合并中丢失，一旦命中即 ReferenceError。**正确形态 = 取本单侧**：删除整个跳过分支（含 `reason: '覆盖率报告暂不支持 Swift 项目…'` 与 `f_swiftSkipNotice` 的调用），保留 dev 侧 TS 覆盖率改动与本单 `f_runSwiftCoverage` 及其 V1/V2 产物读取；BUG-20261215-019 的跳过行为由本单 SPEC-09 取代（README「取代说明」、test-cases.md SC-13 / SC-14 已按此修订）。修正后本单 SC-08 / SC-09 / SC-10 与新增登记的 SC-13 / SC-14 应全部转绿。

### TS 与 Swift 共存核查（本轮实测）

- 本单 5 份测试文件在合并态实跑：swift-mode-routing（4 例）、swift-confirm-reverify（2 例）、swift-scheduled-run（1 例）、swift-release-maintest（1 例）全部通过；swift-run-coverage 的 SC-03 与护栏通过，SC-08 / SC-09 / SC-10 因上述合并方向错误红灯（预期，整合后转绿）。
- dev 新增路径不受本单影响：`ts-cases-req-20261216-009.test.mjs` 5/5 通过；`i_closeoutCases` 的 tsFiles 分组、`case-run.mjs` 的 TS 运行器推导与本单 Swift 分支互不干扰（worktree-verification 合并已含两侧）。
- 修订登记的 BUG-20261215-019 用例（SC-13 / SC-14）当前红灯，红灯点即上述合并方向错误（400「f_swiftSkipNotice is not defined」/ 覆盖率报告未生成），整合后转绿。

### 复工核对清单（开发轮）

1. 同步原来源分支（dev 可能又前移），按上述方向修正 `case-coverage.mjs` 合并。
2. `npm run lint`（0 错误 0 警告）+ 本单登记用例（6 份测试文件，含 SC-13 / SC-14）全绿 + REQ-20261216-009 的 TS 用例与 BUG-20261215-019 修订用例回归通过。本轮实测的唯一下 lint 项正是合并缺陷本身：`case-coverage.mjs:125 no-undef f_swiftSkipNotice`（停放快照既有，非本轮引入）——按上述方向删除跳过分支后随之消失。
3. 全量 `npm test` 通过后按既有收口流程上报（上轮的 test-report.md 结论口径沿用，更新本轮实测数据）。

### 复工完成记录（2026-12-17，dev-m，run run-20261217-1160）

1. **dev 未前移**（工作区 HEAD 已含 dev 205623a2d），无需再同步；按指引修正 `case-coverage.mjs`：删除整个「暂不支持」跳过分支（含 `f_swiftSkipNotice` 调用），保留本单 `f_runSwiftCoverage` 与 dev 侧 TS 改动，原地留整合说明注释。`worktree-verification.mjs` 复核确认：与 dev 的差异恰为本单 SPEC-05 模式路由（dev 的 TS 分组、零匹配护栏、`i_swiftCaseExecuted→i_swiftRangeExecuted` 的证据口径演进都正确保留），标记行移除后即为正确整合形态。
2. 实测：`npm run lint` 0 错误 0 警告；本单登记用例（6 份文件，含 SC-13 / SC-14）+ 护栏 2 例 + TS 回归 5 例共 20 例全部通过——SC-08 / SC-09 / SC-10 / SC-13 / SC-14 随整合转绿，红灯点即被删除的跳过分支，与指引预判一致。
3. 全量 `npm test`：2093 例 2048 通过、45 失败。失败集合与本单改动入口无交集，且在 dev 原始检出（205623a2d）上复现同一批失败（代表性 6 文件对照两侧结果一致；dev 全量对照见 test-report.md）——属 dev 合并态既有问题（stack-support.md 打包门禁、REQ-20261216-008 与 REQ-20261216-009 的提示词断言冲突、cron 家族 lite-board 装配超时），修复分属各自条目，本单不越界改动；v2 口径的本单验证范围（lint + 关联用例）全部满足，按既有收口流程上报。
