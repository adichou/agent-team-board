# 测试用例 — REQ-20261215-002 ATB 支持 Swift 技术栈优化

> 用例从真实入口驱动：模拟 Agent 经宿主终端工具完整执行 `atb.mjs`（refine next/done、loop
> next/claim/report/receipt/mergeback/fulltest），看板数据与项目文件落 lite 内存卷，Git 用真
> Git（lite-cmd-git）；node --test / ESLint / swift / npm 在外部命令边界承接——ESLint 用仓库真实
> 配置检查样例 JS 文件，swift / npm 按场景装配输出与退出码，命令账本（argv、cwd）作外部命令观测面。

## 用例统计

**登记 9 例，全部是本单新行为的红灯用例（登记时实现未落地，9 例均以有效断言失败 ERR_ASSERTION
通过上一轮分析上报核验：当时实现按 JavaScript 解析 `.swift` 引用、规格映射只认 code-ref-js、
登记检查只扫 JS 文件、全量验证固定 npm test）。** 另有既有护栏用例继续覆盖 Node 现状（不登记），
没有占位用例。

**本轮修订（开发轮交回分析，run run-20261215-151935-6b08）：开发轮已把实现落在条目工作区，
上报核对时发现 3 例装配自身有缺陷（任何实现都无法通过），本轮修订装配后对工作区实现全部通过，
方法名与登记引用块保持不变（本轮无新增登记）——**

- **SC-01（修订）**：断言 3 读取装配函数未返回的 swift 命令账本必 TypeError；装配补建并返回账本。
- **SC-05（修订）**：互异性断言把合回前验证与合回后复验两阶段的相同过滤表达式都计入（复验是
  合回必经阶段，同一表达式按阶段重复属预期）；改为按登记集合去重后断言互不相同、各带测试目标限定。
- **SC-06 / SC-07（修订）**：场景写明只登记 Alpha 目标，装配却登记 Beta 引用且未播种该文件
  （合回在「文件未找到」处被拒，遮蔽了编译 / 断言失败的诊断）；条目文档构造改为按场景登记目标。
  SC-06 的重试改走系统登记的合回重试入口 `atb run autocommit`——失败条目不再进待合回清单，
  且本轮全量测试已留真实结果后 `loop mergeback` 不再受理同一轮重试。

| 规格 | 用例（SC） | 数量 | 测试文件 / 方法 |
| --- | --- | --- | --- |
| SPEC-01 支持 Swift 用例引用 | SC-01 | 1 | `scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs` · `testRefineDoneAcceptsSwiftReferences` |
| SPEC-01-1 规格映射识别 code-ref-swift | SC-01 | 1 | 同上（与 SPEC-01 共用） |
| SPEC-01-2 分析上报按围栏语言核验 | SC-01 | 1 | 同上（与 SPEC-01 共用） |
| SPEC-01-3 开发上报登记检查识别 code-ref-swift | SC-04 | 1 | 同上 · `testReportBlocksUnregisteredSwiftCases` |
| SPEC-01-4 多语言引用并存按各自语言校验 | SC-02 | 1 | 同上 · `testRefineDoneChecksSwiftRefInMixedDocument` |
| SPEC-01-5 引用错误按语言报错 | SC-03 | 1 | 同上 · `testRefineDoneRejectsExtensionMismatch` |
| SPEC-02 支持合回前与合回后的 Swift 关联用例 | SC-05 | 1 | 同上 · `testMergebackRunsSwiftCaseFilters` |
| SPEC-02-1 Swift 关联用例真实运行 | SC-05 | 1 | 同上（与 SPEC-02 共用） |
| SPEC-02-2 同名方法可定位区分 | SC-05 | 1 | 同上（与 SPEC-02 共用） |
| SPEC-02-3 异常可定位诊断 | SC-06、SC-07 | 2 | 同上 · `testMergebackReportsSwiftRunFailures`、`testMergebackRejectsZeroMatchRun` |
| SPEC-03 按项目技术栈执行全量验证 | SC-08 | 1 | 同上 · `testFulltestUsesAtbLintestForSwiftPackage` |
| SPEC-03-1 具备 atb-lintest 的 SwiftPM 包 | SC-08 | 1 | 同上（与 SPEC-03 共用） |
| SPEC-03-2 普通 SwiftPM 包 | SC-09 | 1 | 同上 · `testFulltestUsesSwiftTestForPlainPackage` |
| SPEC-03-3 真实结果留痕与复测 | SC-08 | 1 | 同上（与 SPEC-03 共用） |

用例影响：上一轮全部为新增（新文件 `scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs`）。
本轮只修订上列 SC-01 / SC-05 / SC-06 / SC-07 的装配代码，不涉及其它测试文件。按被改入口反查
全部调用方核查既有用例——`i_verifyRefineTests` / `i_verifySpecMapping` / `i_checkCaseRegistration` /
`i_closeoutCases` / `i_runCloseoutChecks` / `f_runRoundFullTest` 的既有测试
（refine-verification-req-20261124-002、refine-existing-refs-bug-20261128-008、
refine-spec-baseline-req-20261201-001、dev-report-spec-mapping-req-20261201-003、
case-registration-req-20261125-004、dev-loop-fulltest-bug-20261212-010、
dev-loop-fulltest-rerun-req-20261214-007、closeout-timeout-bug-20261213-004）
全部只登记 JS 引用或跑 Node 世界：本单对 JavaScript 引用的判定分支与 npm test 路径保持原样
（SPEC-03 Node 现状保留），既有用例不受影响、不修改；开发轮上报时 97 个既有守卫用例通过，
本轮未改动任何业务源码。

关联用例命令：`node --test scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs`
lint 命令：`npm run lint`；当前红绿结果：9/9 通过（开发轮实现已在条目工作区、尚未合回 dev；
本轮修订装配后实跑全绿），`npm run lint` 0 错误 0 警告。登记时的红灯核验由上一轮 refine done
完成，本轮领取记录已含全部引用块（无新增登记），按领取时已有登记口径不重复执行与 lint。

## 具体用例

### SPEC-01 支持 Swift 用例引用

规格原文：支持 Swift 用例引用。分析、开发上报和规格映射识别 code-ref-swift，保留测试文件与方法的对应关系。支持同一条目中的合法多语言引用，按各自语言校验。

正常流程：Swift 项目条目以 code-ref-swift 围栏登记测试引用（path 为项目内相对 `.swift` 路径、
method 为文件中唯一方法名），分析上报按 Swift 语言解析并要求有效断言红灯。异常流程见 SPEC-01-4 /
SPEC-01-5；父项断言由 SC-01 的整链路（识别 + 解析 + Swift 运行器红灯核验 + 完成回执）承载。

##### SC-01 分析上报识别 code-ref-swift 并按 Swift 语言核验

场景：条目只有 code-ref-swift 引用时 refine done 应成功（规格映射计为用例引用、核验按 Swift
语言执行、swift 运行器真实被调用、条目自动转入计划）。输入：声明 litenvi-swift 的 SwiftPM
项目 + 样例 Swift 测试方法 + code-ref-swift 引用；swift 装配为断言失败（红灯输入）。
预期：refine done 退出码 0、状态 planned、swift test --filter 账本至少一条。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testRefineDoneAcceptsSwiftReferences"}
```

### SPEC-01-1 规格映射识别 code-ref-swift

规格原文：规格映射识别 code-ref-swift。前置：条目 README「规格」节列出带编号规格，用例文档对应规格条目内写 code-ref-swift 引用块（path 为项目内相对 `.swift` 路径、method 为该文件中唯一方法名）。操作：AI 分析上报（refine done）或开发上报触发规格映射核验。预期：该引用块与 code-ref-js 同样计为该规格的用例引用，映射核验不因围栏语言为 swift 而报「没有用例引用」。

##### SC-01 分析上报识别 code-ref-swift 并按 Swift 语言核验

SC-01 的 refine done 覆盖本规格：上一轮登记时实现因规格映射只认 code-ref-js 而报「缺少
code-ref-js 引用块」（红灯），实现落地后同一输入完成上报（映射判定与 code-ref-js 同一），断言见上。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testRefineDoneAcceptsSwiftReferences"}
```

### SPEC-01-2 分析上报按围栏语言核验

规格原文：分析上报按围栏语言核验。前置：本轮领取后登记的 code-ref-swift 引用指向存在且方法唯一的 `.swift` 文件（Swift 方法无需 Node test()/it() 注册形态）。操作：refine done。预期：引用解析到「文件 + 方法」；本轮新登记的 Swift 用例按 Swift 运行器真实执行并要求有效断言红灯，不做 ESLint；领取时已有的引用块照旧只解析、不执行、不 lint。

##### SC-01 分析上报识别 code-ref-swift 并按 Swift 语言核验

SC-01 断言 swift 运行器被真实调用（`swift test --filter` 账本）且回执成功，覆盖「Swift 用例按
Swift 运行器核验红灯、不做 ESLint」；JS 引用的核验行为由既有用例（refine-verification-req-20261124-002）
继续护栏，不随本单登记。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testRefineDoneAcceptsSwiftReferences"}
```

### SPEC-01-3 开发上报登记检查识别 code-ref-swift

规格原文：开发上报登记检查识别 code-ref-swift。前置：litenvi 生效（V2）的 SwiftPM 项目，任务设置 testing 分区声明了测试目录（testDirs）。操作：开发在工作区新增未登记的 Swift 测试方法后执行 atb report。预期：上报被拦下，逐条列出来自 `.swift` 文件的未登记用例（文件、用例名、方法）；以 code-ref-swift 登记到条目用例文档后放行。

##### SC-04 未登记的 Swift 用例拦下开发上报

场景：领取后在声明测试目录（testing.testDirs = Tests）内新增未登记的 Swift 测试文件，atb report。
预期：上报被拒、反馈含「未登记」并点名新增文件。上一轮登记时实现对 `.swift` 文件视而不见、
report 通过（红灯），实现落地后未登记用例按规格拦截。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testReportBlocksUnregisteredSwiftCases"}
```

### SPEC-01-4 多语言引用并存按各自语言校验

规格原文：多语言引用并存按各自语言校验。前置：同一用例文档同时登记 code-ref-js 与 code-ref-swift 引用。操作：refine done。预期：JS 引用按 ESLint + node --test 核验，Swift 引用按 Swift 运行器核验，互不干扰；任一侧引用错误（如 Swift 方法不存在）整次核验拒绝并逐条报错，不得因另一侧合法而放行。

##### SC-02 多语言并存时 Swift 引用按各自语言校验

场景：合法 JS 引用 + method 写错的 Swift 引用并存，refine done。预期：整次核验拒绝且错误指出
缺失的 Swift 方法（不得忽略 code-ref-swift 块）。上一轮登记时实现忽略 Swift 块、核验放行（红灯），
实现落地后按规格拒绝。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testRefineDoneChecksSwiftRefInMixedDocument"}
```

### SPEC-01-5 引用错误按语言报错

规格原文：引用错误按语言报错。前置：code-ref-swift 引用的 path 指向非 `.swift` 文件，或 code-ref-js 引用的 path 指向 `.swift` 文件。操作：refine done。预期：报「扩展名与语言不符」并列出文件与语言；方法缺失或不唯一按各语言现有口径报「未找到方法」「方法不唯一」。

##### SC-03 扩展名与语言不符时分析上报被拒

场景：code-ref-swift 引用 path 指向样例 `.mjs` 文件，refine done。预期：拒绝且错误包含
「扩展名与语言不符」。上一轮登记时实现忽略该引用块、核验放行（红灯），实现落地后按规格拒绝
（code-ref-js 指向 `.swift` 的既有报错行为由 SC-02 的同一解析路径护栏）。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testRefineDoneRejectsExtensionMismatch"}
```

### SPEC-02 支持合回前与合回后的 Swift 关联用例

规格原文：支持合回前与合回后的 Swift 关联用例。SwiftPM 项目根据登记的 Swift 测试方法运行 swift test --filter，支持同名方法的可定位区分。验证真实发现并执行了目标用例，空匹配、编译失败或断言失败应有可定位诊断。

正常流程由 SC-05 承载（合回成功 + 按目标过滤 + 同名区分）；异常由 SC-06 / SC-07 承载。合回后
复验与合回前验证共用同一命令构造与执行路径（i_runCloseoutChecks 的同步 / 异步孪生），等价合并
依据：两者只差阶段名与执行面，同一登记集合生成同一 swift test --filter 命令。

##### SC-05 合回验证按目标过滤运行登记的 Swift 用例

场景：两个测试目标各含同名方法 testExample 且均登记，report → receipt → loop mergeback，
swift 装配为通过。预期：合回成功、swift --filter 调用至少两条，过滤表达式按登记集合去重后互不
相同（合回前验证与合回后复验是合回必经的两个阶段，同一表达式按阶段重复出现属预期）、各自限定
AlphaTests / BetaTests 目标。上一轮登记时实现忽略 Swift 引用、合回后全量验证走 npm test（红灯），
实现落地后按规格合回并按目标过滤。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testMergebackRunsSwiftCaseFilters"}
```

### SPEC-02-1 Swift 关联用例真实运行

规格原文：Swift 关联用例真实运行。前置：条目用例文档登记 code-ref-swift 引用，项目根有 Package.swift。操作：合回（上报自动收口或 atb loop mergeback）触发合回前验证；已合入条目经「确认并继续 / 重新核验」触发合回后复验。预期：登记的 Swift 用例按 swift test --filter 真实执行（每个测试目标一条命令，过滤表达式以测试目标限定），不再按 JavaScript 解析 `.swift` 文件；输出核验确认登记方法确实被执行；退出码与输出按现有口径记入验证记录（test-report 的合回前验证 / 合回后复验段与运行日志）。

##### SC-05 合回验证按目标过滤运行登记的 Swift 用例

SC-05 断言 swift --filter 命令真实发起（命令账本）且合回不再被「扩展名与语言不符」阻塞，退出码
与输出随 i_closeoutCommand 的既有记录口径落盘（验证记录字段不随本单扩列），断言见上。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testMergebackRunsSwiftCaseFilters"}
```

### SPEC-02-2 同名方法可定位区分

规格原文：同名方法可定位区分。前置：不同测试目标中存在同名 Swift 测试方法且均已登记。预期：各方法生成带测试目标限定的过滤表达式（互不相同），分别核验执行，同名方法不混淆、不合并。

##### SC-05 合回验证按目标过滤运行登记的 Swift 用例

SC-05 以 AlphaTests / BetaTests 两目标的同名方法断言过滤表达式互不相同且各带目标限定，断言见上。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testMergebackRunsSwiftCaseFilters"}
```

### SPEC-02-3 异常可定位诊断

规格原文：异常可定位诊断。预期：swift test 空匹配（输出中没有登记方法的执行记录）不得按退出码 0 判通过；编译失败、断言失败均判验证失败；失败原因包含可定位信息（登记方法名、测试目标名或编译 / 断言错误输出），能照着找到问题。

##### SC-06 Swift 用例编译与断言失败的原因可定位

场景：swift 先装配为编译失败（退出码 1、错误输出带样例标记），loop mergeback 被拒后改为断言
失败（✘ + 错误详情），经系统登记的合回重试入口 `atb run autocommit` 重新合回（失败条目不再进
待合回清单，且本轮全量测试已留真实结果后 `loop mergeback` 不再受理同一轮重试）。预期：两次均
合回被拒，原因分别包含编译错误输出与登记方法名 / 断言错误输出。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testMergebackReportsSwiftRunFailures"}
```

##### SC-07 空匹配不按退出码放行

场景：swift 装配为退出码 0 但输出不含登记方法的执行记录，loop mergeback。预期：合回被拒且原因
指明登记方法未被执行（不得凭退出码 0 判通过）。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testMergebackRejectsZeroMatchRun"}
```

### SPEC-03 按项目技术栈执行全量验证

规格原文：按项目技术栈执行全量验证。优先使用项目明确配置的验证命令。具备 atb-lintest 的 Swift 包可用 swift package --disable-sandbox atb-lintest，普通 Swift 包使用 swift test。将真实退出码与输出记录到看板，保留 Node 项目的现有行为。

Swift 侧由 SC-08 / SC-09 承载（命令选择 + 留痕 + 复测）；「保留 Node 项目的现有行为」由既有护栏
用例（dev-loop-fulltest-bug-20261212-010 的 npm test 命令、次数与留痕断言）继续覆盖，不随本单登记——
本单不改 Node 分支行为，无新行为可红灯。「优先使用项目明确配置的验证命令」的配置载体见 README
待确认事项 1，本单按技术栈缺省命令落地。

##### SC-08 atb-lintest 包全量验证选 swift package 并真实留痕

场景：Package.swift 声明 ATBLintest 命令插件的 Swift 包走 report → receipt → loop mergeback，
lintest 槽先装配为通过、复测前改为失败。预期：恰好一次 swift package --disable-sandbox
atb-lintest 且在项目根、npm test 零调用、fulltest 留痕 passed 与被测提交、日志含真实输出；
--rerun 按真实失败留痕、不一致手填通过被拒。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testFulltestUsesAtbLintestForSwiftPackage"}
```

### SPEC-03-1 具备 atb-lintest 的 SwiftPM 包

规格原文：具备 atb-lintest 的 SwiftPM 包。前置：项目根 Package.swift 声明了 atb-lintest 命令插件（如 atb-swift-lint）。操作：合回后 ATB 自动发起的全量验证，或 atb loop fulltest --rerun 显式复测。预期：执行 swift package --disable-sandbox atb-lintest，不执行 npm test。

##### SC-08 atb-lintest 包全量验证选 swift package 并真实留痕

SC-08 断言命令选择（swift package --disable-sandbox atb-lintest 恰好一次、npm test 零调用），
断言见上。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testFulltestUsesAtbLintestForSwiftPackage"}
```

### SPEC-03-2 普通 SwiftPM 包

规格原文：普通 SwiftPM 包。前置：项目根 Package.swift 未声明 atb-lintest。预期：全量验证执行 swift test，不执行 npm test。

##### SC-09 普通 Swift 包全量验证选 swift test

场景：无插件的 Package.swift，report → receipt → loop mergeback。预期：项目根恰好一次
swift test、npm test 零调用、fulltest 留痕 passed 且被测提交为合回后 dev 提交。上一轮登记时
实现固定 npm test（Swift 包上必然失败或假通过，红灯），实现落地后按技术栈选择 swift test。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testFulltestUsesSwiftTestForPlainPackage"}
```

### SPEC-03-3 真实结果留痕与复测

规格原文：真实结果留痕与复测。预期：全量验证的通过 / 失败 / 启动失败状态、被测提交与日志路径按现有 fulltest 留痕口径可查（atb loop check），日志原文含真实输出；真实失败可经 atb loop fulltest --rerun 复测并以新结果留痕，申报结果与真实结果不一致时留痕被拒、loop 不放行。

##### SC-08 atb-lintest 包全量验证选 swift package 并真实留痕

SC-08 断言留痕（status / commit / logPath / 日志原文）、--rerun 复测按真实失败留痕、手填不一致
被拒，断言见上；启动失败（start-failed）与重试入口由既有护栏（dev-loop-fulltest-bug-20261212-010
SC-02，npm test 启动失败同路径）覆盖，Swift 命令沿用同一留痕字段。

```code-ref-js
{"path": "scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs", "method": "testFulltestUsesAtbLintestForSwiftPackage"}
```

## 范围边界与不适用通道

以下通道经影响面核对（对象：条目用例文档的 Swift 测试引用与 Swift 项目验证）后确认不在本单
改动范围，均为现状保持而非范围裁剪：

- 页面「测试用例」页签对 code-ref-swift 的源码展示已由 REQ-20261107-001 支持（case-source 服务端
  Swift 结构扫描 + case-ref 渲染），本单不改；单用例「运行」按钮仍仅对 JS 用例开放（Swift 单跑需
  SwiftPM / Xcode 环境，REQ-20261203-001 已按「明确不支持 + 说明」处理），维持现状。
- 覆盖率报告（node --experimental-test-coverage）为 Node 专属机制，Swift 不适用，本单不扩展。
- 每日定时测试（cron-tasks）基于 package.json 的 lint / test:coverage 脚本编排，Swift 包不适用，
  本单不扩展（如需 Swift 定时验证另行登记）。
- 发布前 main 全量测试（build-main-test）对无 package.json 项目按 skipped 跳过，Swift 包不会走
  npm test，维持现状。
- Swift 测试输出解析沿用 ✔ / ✘ 用例行与退出码口径（与 confirm-store 的既有识别一致）；真实
  atb-swift-lint 的上报与合回重试核对属验收标准第 3 条，由人工 / 开发阶段在真实项目执行。
