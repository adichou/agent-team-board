# 设计 — BUG-20261225-010 Swift 用例断言失败被误报为「编译失败（未进入用例执行）」

> 由 Agent 在分析阶段核实与补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：未定位（排查过程：误报出自 `scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftRangeVerdict`——请求的方法没有被认出「执行记录」时，只要输出同时含 `error:` / `warning:` 词形和 build 类词形，就归为编译失败。没有确认是哪次提交引入。两条相关的已合入改动供排查参考，编号经 `atb list` 核验存在：BUG-20261225-003（提交 77200b8b0）放宽了编译失败的词形、不再要求行首，会让「Caught error:」这类输出更容易满足编译失败的词形条件，但根因更可能在执行记录识别一侧；BUG-20261224-007（提交 5e349a04c）把逐方法失败的合回原因改成了聚合摘要。）

补充（分析核实）：执行记录识别一侧只认两种形态——「✔/✘ + 方法名」原生行（`i_swiftCaseExecuted`）与「✔/✘ Test "展示名" passed|failed」汇总行（BUG-20261222-005 / BUG-20261222-013 加入）。V2 插件的终端摘要（digestLines，atb-swift-lint REQ-20261222-001 起）「筛选用例 …：passed|failed（…）」形态从未被纳入识别，引入时间点即摘要行形态上线而识别未跟进，具体提交未定位。

## 根因分析（已按真实输出核实）

真实现场：litenvi-swift BUG-20261224-001 合回前验证，完整命令留痕 `0045.json`（只读：`/Users/adichou/Documents/src/litenvi-swift/agent-team-board/runtime/commits/verification/BUG-20261224-001/1798160356736-cc978efb/0045.json`），误报原文在 `runtime/dispatch/runs/run-20261225-008/run.json` 的 `autoCommit.errorFull`。

误报链路（三步，全部有留痕证据）：

1. **执行记录认不出**：iOS 任务经 xcodebuild 执行，插件从结果包取证，stdout 的逐用例记录只有终端摘要形态——「筛选用例 LiteUITests.LiteFolderPickerTests/testLaunchFolderSelectionPathsRestoresOriginalPicker → …：failed（任务 ios，引擎 swiftpm，框架 swift-testing，显示名 iOS 启动参数临时覆盖选盘序列）」+ 缩进行「失败（assertion）：Caught error: .deliveryTimedOut(…)」。`i_swiftRangeExecuted` 的两种识别形态都不命中（摘要行不以 ✔/✘ 开头；`✘ Test "展示名" failed` 行在输出里不存在），且合回失败结论路径（`worktree-verification.mjs` `f_swiftFailureVerdict` / 批量回退 `f_swiftBatchVerdictOf` 的 fiveClassOf）调用 `i_swiftRangeVerdict` 时只传方法名、不传 `displayNameOf`——请求方法被判「无执行记录」（hit 为空）。
2. **编译失败词形误命中**：`i_swiftRangeVerdict` 在 hit 为空时按词形兜底。现场 stderr 同时含「error: 测试任务 ios：…」（满足 error: 词形，BUG-20261225-003 放宽后不限行首）与「Building for debugging… / Build complete! / xcodebuild」（满足 build 类词形）→ 归为 build「编译失败（索引/构建阶段失败（未进入用例执行））」。这两个词形在 V2 插件的成功构建 + 用例失败输出里**必然同时出现**（构建进度是正常输出，error: 汇总行是测试任务失败的正常表达），只要执行记录认不出就必然误报。
3. **插件自己已给出正确答案而未被使用**：stdout 第一行摘要「筛选用例定性：assertion-failure」与逐用例行「失败（assertion）：Caught error: …」已明确断言失败与断言信息，分类逻辑没有读它。

同根的另一使用点（分析阶段反查）：`i_swiftRangeExecuted` 的所有调用方共享该缺口——合回逐方法零匹配拦截（`worktree-verification.mjs` `f_swiftZeroMatch`）、全量失败重跑执行确认与注记（`batch.mjs`）、条目测试卡单跑通过判定（`case-run.mjs`）。摘要行形态的**通过**输出（退出码 0）会被「零匹配不假通过」误判失败（SC-02 红灯复现）。

## 方案

**核心：把「筛选用例 …」摘要行纳入共享执行记录识别，断言失败优先。**

1. `scripts/lib/stack-support/swift/lintest-info.mjs` — `i_swiftRangeExecuted`：输出里的「筛选用例 <请求标识或含方法名的标识> → …：passed|failed|not-executed|not-found（任务 …）」逐用例摘要行认作该方法的执行记录（「已执行」与「通过与否」解耦的既有口径不变，failed 也算已执行）。识别与既有两形态（✔/✘ + 方法名、✔/✘ Test "展示名" …）并列，不改变任何既有形态的判定结果。
2. 同文件 `i_swiftRangeVerdict`：断言失败分支（failedRecorded）同样认摘要行 failed 形态；归类「断言失败」时 detail 带上用例名与断言信息（摘要行下一行缩进的「失败（assertion）：<断言信息>」内容，如 `Caught error: .deliveryTimedOut(…)`）。编译失败分支前提不变——只有确实无用例执行记录时才可达（步骤 1 落地后摘要行输出不再落入该分支）。
3. 使用点不逐个改：`worktree-verification.mjs`（`f_swiftZeroMatch` / `f_swiftFailureVerdict` / `f_swiftCloseoutGroups` / 批量回退 fiveClassOf）、`batch.mjs`（重跑执行确认与注记）、`case-run.mjs`（单跑通过判定）、`refine-verification.mjs`（合回红灯核验分类）都经共享函数消费识别结果，步骤 1/2 落地即生效。结构化结果通路（批量 + `--result-json`）不变：结构化结果可信时仍按结构化结果逐方法核对（REQ-20261224-005 口径），摘要行识别只在输出形态判定处生效。

**明确不动（写明原因）**：`refine-verification.mjs` `f_checkSwiftRed` 里的独立行扫描（`/^\s*[✔✘]\s+/` + 行内含方法名的红灯行判定）不在本单改动面——红灯核验误报需要 iOS 摘要行形态项目的分析红灯现场，目前未见实际发生（litenvi-swift 现场是合回通路）；修复它需同时改红灯/绿灯行判定语义，超出本单已确认的「失败原因分类」范围，建议出现现场后单独登记。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。本单为既有输出形态识别修正，无开源库引入。

## 实施记录（开发阶段，2026-12-25）

实现按方案落在 `scripts/lib/stack-support/swift/lintest-info.mjs` 一个文件，全部使用点（合回零匹配拦截、
合回失败结论分类、批量回退五类、全量重跑执行确认与注记、单跑通过判定、分析合回核验）经共享函数生效，
零使用点改动：

- 新增私有 `f_swiftDigestStatusOf`：解析「筛选用例 <请求标识> → <规范标识>：passed|failed|not-executed|not-found（任务 …）」逐用例摘要行的状态词形；「筛选用例定性：…」总行与「筛选用例整体定性 …」汇总行不带「：状态（」词形，不误命中。
- 新增私有 `f_swiftDigestAssertionOf`：取该方法 failed 摘要行之后、下一条摘要行或非缩进行之前的首条「失败（assertion）：<断言信息>」缩进行内容（超 300 字符截断留「…」）；没有随附断言行返回 null。
- `i_swiftRangeExecuted` 增加摘要行形态：passed / failed 都算已执行（「已执行」与「通过与否」解耦的既有口径不变，failed 也算已执行）；**not-executed / not-found 不计已执行**——它们是插件对请求的处理记录、不是已执行证据，「零匹配不假通过」既有口径不变（退出码 0 且只有 not-found 摘要行的病态输出仍判失败，不产生假通过）。方法名行内匹配与 `i_swiftCaseExecuted` 同口径，不引入跨用例串认。
- `i_swiftRangeVerdict` 断言失败分支同样认 failed 摘要行；detail 附断言信息（单一失败用例不重复点名，多失败用例逐个冠名区分）。摘要行识别落地后，passed / failed 摘要行输出的方法已进 hit，编译失败词形兜底对该输出不再可达；「真编译失败仍报编译失败」护栏（lintest-range SC-08 / SC-07 / SC-10）输入不含摘要行，判定不变。

边界与未覆盖：not-executed / not-found 摘要行形态无确认现场，本单按「处理记录、非执行证据」保守处理，
编译失败词形兜底对该形态保持原判定（与「真编译失败仍报编译失败」同向）；分析红灯核验独立行扫描
（UC-02）不在本单改动面，维持原结论。

验证（工作区实测，2026-12-25）：`npm run lint` 退出码 0；本单关联 2 例转绿（修复前为登记红灯）；
用例影响表回归 6 份 27 例全绿；SC-02 界面用例单跑循环 5 次全过、与同族 lintest-manual-run 并行 1 次通过。

## 风险与边界

- 摘要行识别按「行内含请求方法名（或请求标识）+ 行形匹配」判定，与 `i_swiftCaseExecuted` 的方法名匹配口径一致；不同用例同名摘要行（同请求多个标识）按逐行各自匹配，不引入跨用例串认。
- 既有护栏不得回退：真编译失败（无用例记录 + 构建诊断词形）仍报编译失败（lintest-range SC-08）；汇总行不能冒充执行证据（SC-07）；插件能力缺失分类（SC-10）；批量结构化结果逐方法核对（REQ-20261224-005）。回归清单见 test-cases.md。
