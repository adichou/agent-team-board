# 设计 — REQ-20261224-005 Swift 合回复验合并筛选调用以复用索引构建

> 由 AI 分析（run-20261224-185824-6f3a，owner refine-5）在完善阶段补全；人可随时批注。

## 背景

合回验证（合回前验证 / 合回后复验 / 清理复验）对已接入 atb-lintest 的项目逐方法串行发起插件范围命令，索引构建重复执行（现场两条命令各约 153 秒 / 154 秒，用例本身约 0.001 秒）。本单把同一验证阶段、同受检目录、同受检提交的登记方法合并为一次批量调用，并按插件的 `--filter-result-json` 结构化结果逐方法核对证据。

## 方案（改动落点与执行形态）

### 现有落点代码地图（2026-12-24 分析核实）

| 环节 | 位置 | 现状 |
| --- | --- | --- |
| 登记用例收集（swift 组：目标 / 链 / 标识） | `scripts/lib/worktree-verification.mjs` `i_closeoutCases` | `cases.swift`：Map<目标, { file, target, chains, paths }>，链与登记路径跟方法走（BUG-20261221-011 / BUG-20261222-012 口径）——本单沿用，合并时跨目标展开为「方法 → 过滤实参」的稳定清单 |
| 合回验证命令执行（同步体 / 异步体） | 同文件 `i_runCloseoutChecks` / `i_runCloseoutChecksAsync` | swift 组逐方法一条 `i_swiftRangeArgsOf(mode, filter)` 命令（V2：`swift package --disable-sandbox atb-lintest --filter <标识>`），零匹配经 judge 回调在截断前判定（BUG-20261223-005）——本单把这里的逐方法循环改为「V2 一次批量调用 + 逐方法证据核对；V1 与回退保持逐方法」 |
| 失败结论分类 | 同文件 `i_closeoutFailure` / `f_swiftFailureVerdict` + `lintest-info.mjs` `i_swiftRangeVerdict` | 五类分类按输出形态归类——本单在其上补「按结构化结果逐方法核对」的证据来源，分类词汇沿用 |
| 调用方 | `scripts/lib/worktree.mjs`（合回前验证 ×2、合回后复验 ×2、清理复验同执行体） | 传入 `logDir`（`<板根>/runtime/commits/verification/<条目>/<时间戳>-<随机>`）、step、root、revision——本单不改调用面，批量结果文件落在同一 logDir |

### 批量调用形态（SPEC-01 / SPEC-04）

- 收集：对 `cases.swift` 全部目标组展开去重的过滤实参清单（`i_swiftFilterArg(目标, 方法, 链)`，登记顺序稳定排序，重复标识去重并保留登记记录）。
- V2（`i_swiftModeOf(root).mode === 'v2'`）：每个验证阶段（每次 `i_runCloseoutChecks` / Async 调用）发起一次命令 `swift package --disable-sandbox atb-lintest --filter <标识1> --filter <标识2> … --filter-result-json <logDir>/swift-filter-result-<序号>.json`（序号按本次验证运行内的批量调用次序，两阶段各自独立 logDir 天然隔离）。
- V1 / 未接入：保持既有逐方法循环（`swift test --filter <标识>`），行为与结论口径不变。
- 同步体与异步体同一逻辑（`judge` 回调机制保留，供输出形态分类用完整原文）。

### 结构化结果逐方法核对与阻断（SPEC-02）

结果文件由插件写出；ATB 侧的消费契约（字段形态以受支持插件实际协议为准，字段映射差异经交回分析修订，见下「结构化结果消费契约」）：

1. 读取本次调用的结果文件：缺失、非 JSON、解析失败 → 该次调用的全部登记方法无可信通过证据。
2. 请求标识 ↔ 返回记录逐一对应：每条登记标识恰有一条记录且记录为通过 → 该方法通过；记录缺失 → 该方法「未执行」；多条记录 → 歧义；记录为失败 → 该方法断言 / 执行失败。标识形态映射：登记标识为「目标.类型链/方法」点号形态（`i_swiftFilterArg` 口径），结果记录标识为「目标/类型链/方法」斜杠规范形态（条目创建登记的示意命令与 litenvi-swift 现场形态一致），按等价形态映射比对（首个点号 ↔ 斜杠），不因形态差异判歧义或缺失。
3. 总体成功 = 命令退出码 0 + 结果文件可用 + 每条登记方法都有唯一通过记录；任一不满足即整体失败，失败结论逐方法点名（只对缺失 / 失败方法报告无执行证据，通过方法保留通过证据），保留原始命令输出与退出码。
4. 终端输出的 ✔/✘ 行不再是 V2 批量路径的放行依据（插件从 `.xcresult` 取证的形态，输出可能没有逐条通过行——litenvi-swift REQ-20261215-002 合回前复验实况：两条退出 0 命令的输出只有筛选结果行与「4 条测试通过」汇总，现行输出核对口径各误补记一次零匹配）；输出仅用于失败时的五类分类与原始错误留痕（judge 机制沿用）。输出无用例记录且结果文件也不可用时，按既有零匹配词形归类（兼容 REQ-20261222-003 既有结论消费方）；输出有记录但结果文件缺失 / 损坏 / 与请求不符时，按「未执行（结构化结果缺失 / 损坏 / 与请求不符）」归类——两类都与真正的执行失败分别留痕。
5. 失败补记条目沿用 `f_zeroMatchEntry` 的账本形态（随命令账本落盘、点名方法与所用命令），i_closeoutFailure 汇总为合回失败原因；结构化结果齐全时不得补记零匹配条目（SC-07 实况回归断言账本零匹配记录数为 0）。

### 旧插件兼容回退（SPEC-03）

- 回退判定：批量调用的输出呈既有「插件能力缺失」形态（`i_swiftRangeVerdict` 的 capability 分类：Unknown option / unexpected argument / unrecognized / unsupported / does not support，或点名 `--filter` / `--filter-result-json` 的参数拒绝）→ 判定旧版本能力不足，回退逐方法路径。
- 回退执行：按既有逐方法循环重发（每方法一条范围命令、按输出核对证据、零匹配保护不变）；被拒的批量调用条目与其原始 stderr 已在命令账本留痕，回退原因随该次验证记录注明。
- 不回退的形态：实际用例失败（✘ 记录）、编译失败、零匹配 / 部分未执行、结果文件缺失损坏——一律按 SPEC-02 阻断，不解释成版本不兼容、不自动重跑（用户验收原文口径）。

### 运行记录（SPEC-05）

- 批量调用沿用 `i_closeoutCommand` 账本条目字段（step / at / root / revision / command / args / exitCode / stdout / stderr / error），args 含全部 `--filter` 与 `--filter-result-json` 实参；结果文件保存在同一 logDir、随账本留痕，逐方法结论可从结果文件与补记条目回查。
- 改造前后对照（插件启动次数、构建次数、墙钟时间）与 litenvi-swift 两条 iOS `LiteFolderPickerTests` 回归属现场联调记录，开发合回后在 litenvi-swift 现场实测并记入 test-report.md；本仓测试世界无 Swift 工具链，无法自动化断言（UC-01）。

## 结构化结果消费契约（测试夹具口径，字段待上游定案）

本仓无法读取受支持插件的实际协议（跨仓），分析登记的红灯用例在命令边界装配插件响应；结构化结果文件按**最小消费夹具契约**装配，字段映射随真实插件定案后如需调整，经交回分析修订夹具与断言（先例：REQ-20261222-003 的上游契约映射口径）：

- 文件为 JSON 数组，每条记录对应一次批量调用中的一个请求标识：`{ "id": "<目标/类型链/方法 斜杠规范形态>", "executed": true, "passed": true, "task": "macos" | "ios", "framework": "swift-testing" }`（litenvi-swift 现场形态：iOS 两条 `LiteFolderPickerTests` 记录 task 为 ios、框架为 swift-testing）。
- ATB 至少消费：`id`（与登记标识按等价形态映射比对——首个点号 ↔ 斜杠）、`executed`（是否执行）、`passed`（通过与否）；`task` / `framework` 仅作证据留痕展示，不参与放行判定。
- 字段名、文件结构（数组 / 包裹对象）以上游实际交付为准；「终端无逐条通过行、仅凭结构化结果放行」「记录缺失只对缺失方法报告」「点号 ↔ 斜杠形态映射比对」三条行为不随字段形态变化。

## 公共接口变更声明

无公共接口变更：本单改动收敛在 `scripts/lib/worktree-verification.mjs`（内部实现与私有 / 包内协作函数），不改 `lang-router.mjs` 门面导出与栈目录契约方法面（`arch/stack-public-api.json` 清单不变）；如实现需在 swift 栈目录新增包内协作导出（如批量实参装配 helper），沿 `i_swiftFilterArg` 先例作直接导入的包内协作函数，不进 lang-router 装配与清单。

## 既有用例影响反查（按被改动入口检索调用痕迹）

被改动入口：`i_runCloseoutChecks` / `i_runCloseoutChecksAsync` 的 swift 组执行段。反查全部驱动合回验证 Swift 路径的测试文件（V2 形态清单 + 登记 code-ref-swift + loop 合回世界）：

| 用例（编号与来源） | 实际文件 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 |
| --- | --- | --- | --- | --- |
| REQ-20261222-003 SC-02「合回验证对 atb-swift-lint 依赖项目走插件范围入口」 | `scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` → testMergebackRoutesPluginEntryForLintestDependency | SPEC-01 批量调用形态 | 两阶段范围调用从「逐方法一条、实参恰为四段」变为「一次批量调用、尾部带 `--filter-result-json <路径>`」；原 `assert.deepEqual` 逐字节实参断言失效；桩不写结果文件时按新口径无可信证据、合回被阻断（merged 0） | 修订：文件内 `f_installSwift` 增加批量调用分支（`--filter-result-json` 识别 + 缺省写全通过结果文件），SC-02 断言改为「每阶段一次调用、前五段实参 + 结果文件实参位于运行记录目录」（登记引用方法名不变；修订后当前 dev 上红灯，随本单开发转绿） |
| BUG-20261223-005「CLI 合回识别长输出末尾的登记方法」 | 同上文件 → testMergebackRecognizesLateSwiftEvidence | SPEC-01 / SPEC-02 | 批量调用下证据主源为结构化结果文件；原夹具经 `range` 槽只回长输出、不写结果文件，按新口径合回被阻断（merged 0） | 修订：该用例装配改经 `batch` 槽（写含登记标识的通过记录文件 + 保留长输出原文）；断言预期不变（merged 1、两阶段各执行登记方法） |
| REQ-20261222-003 SC-07 / SC-08 / SC-09（汇总不冒充证据 / 编译失败 / 断言失败分类） | 同上文件 → testMergebackRejectsSummaryOnlyEvidence / testMergebackClassifiesBuildFailure / testMergebackClassifiesAssertionFailure | SPEC-02 异常留痕词形 | 三例输入均为退出码 0 无记录（SC-07）或非零退出（SC-08 / SC-09）；批量路径下「零匹配（结构化结果缺失）」「编译失败」「断言失败」词形与 merged 0 预期保持；`f_installSwift` 批量分支对静态 `range` 槽响应原样回放（不写文件），阻断形态不变 | 不受影响，不修改；核查依据：三例断言均为「合回被拦截 + 分类词形」，SPEC-02 的阻断与词形口径与其兼容（输出无用例记录且结果不可用 → 零匹配词形；非零退出 → 既有五类分类优先） |
| REQ-20261222-003 SC-01 / SC-10（分析红灯核验）、SC-06（全量失败重跑） | 同上文件 | 不在本单范围（refine 核验与 batch.mjs 重跑入口粒度不变） | — | 不受影响，不修改；核查依据：分析红灯核验与失败复跑仍为逐方法入口，本单只改合回验证三阶段的执行段 |
| REQ-20261216-012 SC-03 变体①「V2 合回验证按受检工作区模式路由」 | `scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` → testMergebackVerificationUsesModeEntry | SPEC-01 / SPEC-02 | V2 变体的合回验证经批量调用后，原 `f_installSwift`（`lintest` 槽为 argv 函数、无结果文件写出）不满足结构化证据口径，合回被阻断（merged 0）；实参断言（批量调用携带登记标识）在新形态下仍成立 | 修订：文件内 `f_installSwift` 增加批量调用分支（缺省写全通过结果文件；该文件无 `range` 键，批量分支恒走缺省）；断言预期不变（修订后当前 dev 上绿灯保持——批量分支不影响现有逐方法调用路径，V2 变体在实现落地前由原断言红灯驱动） |

  说明：上表修订动作随本单开发收口生效——`f_installSwift` 的批量分支对当前 dev 的逐方法调用形态无行为影响（当前代码不发 `--filter-result-json`），SC-02 的实参断言修订在当前 dev 上为红灯、随本单实现转绿；SC-07 / SC-08 / SC-09 的阻断词形兼容性由本单 test-cases.md SC-03 / SC-04 的结论词形断言锁定。

其余反查为不受影响（核查依据随列）：`swift-stack` / `swift-filter` / `swift-manifest` / `swift-suite-filter`（SC-02 ～ SC-04）/ `swift-display-name-file` / `swift-display-name-async` / `swift-parameterized-output` 各文件合回世界均为 V1 形态清单（仅声明 litenvi-swift，无 atb-swift-lint / `.plugin`），V1 逐方法形态不变；`js-loader-closeout`、`mergeback-env-atbdir` ×2、`autoplan-doc-commit`、`case-registration` 合回世界无 Swift 登记用例；`worktree-cleanup` 系列无 V2 清单；`lintest-manual-run`、`case-run-swift`、`lintest-confirm-reverify`、`swift-confirm-reverify`（手动运行 / 确认重新核验入口）、`swift-release-maintest`（发布全量）、`xcodeproj-litenvi`（模式判定）不经合回验证 Swift 执行段。

## 风险与边界

- **结构化结果字段未定案**：夹具契约与真实插件协议如有出入，实现按实际契约映射并交回分析修订夹具与断言；「逐方法证据来自本次调用的结构化结果」「记录缺失只对缺失方法报告」两条行为不随字段形态变化。
- **旧插件静默忽略新参数**：接受 `--filter-result-json` 但不写出文件、也不报错的插件无法与「文件写出失败」区分，按 SPEC-02 无可信证据阻断（保守，不假通过）；只有显式拒绝（能力缺失形态）才回退。已交付插件（atb-swift-lint dev b9b4f08）拒绝 `--filter` 的形态属显式拒绝，落回退路径。
- **结果文件与账本同目录**：`i_closeoutCommand` 的账本序号按目录内文件计数推导，结果文件命名独立（`swift-filter-result-<序号>.json`）不与账本 `NNNN.json` 冲突；序号可能因结果文件存在而跳号，属留痕噪声不影响唯一性。
- **合并后单条结论的承载**：一次批量调用对应一条命令账本条目，逐方法结论从结构化结果与补记条目回查；`i_closeoutFailure` 的短文案（REASON_MAX_CHARS 截断口径）需在逐方法点名时保持可定位（点名缺失 / 失败标识优先于通过清单）。
