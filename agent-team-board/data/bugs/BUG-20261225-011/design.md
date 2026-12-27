# 设计 — BUG-20261225-011 Swift 用例登记路径推导测试 target 时按 SwiftPM 目录约定取名，Xcode 工程的 iOS 测试被推成不存在的 target

> 由 Agent 在分析轮维护（2026-12-25 方案收窄修订），人可随时批注。

## 引入来源（源单）

**引入来源：REQ-20261215-002（引入了「SwiftPM 缺省约定 `Tests/<首段>` 即测试 target 名」的缺省推导口径）。**

排查过程（git 取证，均可复核）：

1. 该缺省口径现行代码是 `scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftTestTargetOf` 最后一档正则 `/^Tests\/([^/]+)\//`。该函数与文件都是搬迁产物（REQ-20261218-005，提交 70219f648，把原 `scripts/lib/swift-cases.mjs` 与 `swift-mode.mjs` 的推导逻辑按「口径不变」搬进栈目录），不是口径源头。
2. `git log --follow -- scripts/lib/swift-cases.mjs` 显示该文件由 5 个提交构成：a8ee73c02（REQ-20261215-002）→ 392e638da（BUG-20261215-015）→ 642c01626（BUG-20261215-017）→ f0247d21f（REQ-20261216-012）→ 70219f648（REQ-20261218-005）。`git log --diff-filter=A` 确认 a8ee73c02 是文件新增提交。
3. `git show a8ee73c02:scripts/lib/swift-cases.mjs`（2026-12-15）里 `i_swiftTestTargetOf` 初版就含 `const m = /^Tests\/([^/]+)\//.exec(norm)` 与注释「SwiftPM 缺省测试目录约定」——缺省口径与该函数同时诞生，函数此前不存在。
4. 后续提交只在其**前面**插入更高优先级的推导档：BUG-20261215-015 加了 Package.swift 声明档与 `swiftTargets` 档（EXPECT-01/02），BUG-20261215-017 修声明解析取到依赖 product 名，REQ-20261216-012 加 V1/V2 模式——三者的 diff 都没有改过缺省档本身。

结论：缺省口径由 REQ-20261215-002 引入（提交 a8ee73c02）。该条目登记时的场景是纯 SwiftPM 项目（验收用例用 `Tests/DemoTests` 形态），「`Tests/<首段>` 即 target」在纯 SwiftPM 上恰好成立，Xcode 混合工程（`Tests/iOS` 等 Xcode 同步目录）当时不在考虑范围——缺陷在下游第一个混合工程接入时才暴露。编号经 `atb list` 核验：REQ-20261215-002（done）、BUG-20261215-015（done）、BUG-20261215-017（done）均真实存在。

## 根因分析

### 推导落点（已对照真实工程核实）

`i_swiftTestTargetOf`（`scripts/lib/stack-support/swift/lintest-info.mjs`）按四档顺序推导：

| 档 | 来源 | cam-media-man 上 `Tests/iOS/TransferTests.swift` 的落点 |
| --- | --- | --- |
| 1 | Package.swift 声明的 testTarget（声明 path 目录含全部子目录，最长匹配优先） | 不命中——该工程 Package.swift 只声明 `ConfigTests` path `Tests/Config`（2026-12-25 只读取证） |
| 2 | 任务设置 `testing.swiftTargets`（取第一个） | 不命中——未声明 |
| 3 | 任务设置 `testing.testDirs`（目录下第一段即 target） | 不命中——未声明 |
| 4 | SwiftPM 缺省约定 `Tests/<首段>/` | **命中，产出 `iOS`**——而 Xcode 测试计划里没有叫 `iOS` 的 target，真实计划 target 是 `cam-media-man-mobileLogicTests` 等 |

该工程是 Xcode 工程（`cam-media-man.xcodeproj`）+ SwiftPM（Package.swift）混合：`Tests/Config` 归 SwiftPM（走第 1 档正确推导出 ConfigTests），`Tests/iOS`、`Tests/macOS` 是 Xcode 同步目录、由测试计划声明 target，SwiftPM 清单与看板任务设置里都没有它们的 target 信息——第 4 档的缺省假设在这类目录上不成立。

### 下游现象与插件侧边界（只读参考）

- cam-media-man 的 BUG-20261222-002 四轮收口验证全部「4 条 Tests/iOS 登记用例零匹配」，输出「已尝试的任务与范围：ios（可用 target：ConfigTests）」；其 design.md「合回验证通道缺口核对（2026-12-25，run-20261225-098）」一节确认：插件筛选通道拿到的 target 头就是看板推导的 `iOS`，且该工程上**不存在任何能让这 4 条登记方法通过现行筛选通道的标识写法**——登记本身（路径与方法名）与真实用例一致、没有写错。
- atb-swift-lint 的 BUG-20261225-001 已合回（插件侧提交 e6aa0db）：Xcode 测试计划通道（xcodeOptions 非空的任务）对筛选标识**放行认领**、由 xcodebuild 运行后按结果包取证定性，不再按 SwiftPM 包清单提前拦截——「省略 target」的标识在该通道可达、可定性。这为本单「如实退化」提供了衔接前提。相邻的 BUG-20261225-002（iOS SwiftPM 模拟器通道误报）也在插件侧，与本单无交集。

### 调用链上的其他使用点（四道检查步骤四）

`i_swiftTestTargetOf` 共 5 处生产调用，全部走同一四档推导，因此全部同受影响；修复必须收敛在推导与拼接两处、让全部通路同时生效，不允许只修合回验证一处：

1. `scripts/lib/worktree-verification.mjs`（合回前验证与合回后复验）——本 Bug 现场；
2. `scripts/lib/refine-verification.mjs`（分析上报核验的 Swift 分组）；
3. `scripts/lib/case-run.mjs`（单条运行）；
4. `scripts/lib/confirm-store.mjs`（确认复验）;
5. `scripts/lib/stack-support/swift/lintest-info.mjs`（`i_testOne`，经 lang-router `testOne` 契约方法对外）。

另有 `scripts/lib/batch.mjs` 用 `i_swiftFilterArg` 拼全量失败重跑的过滤实参，其 target 来自 `i_swiftRangeTargetOf`（Package.swift 恰声明一个测试 target 时取之，否则 null）——target 为 null 时重跑实参同样改走「类型/方法」退化形态（`i_swiftFilterArg` 统一收口，无需单独改 batch）。`i_swiftFilterArg` 是唯一拼接点。

## 方案修订记录

- **2026-12-25 第一轮方案（已被人工决策替代）**：任务设置新增 `testing.swiftPathTargets` 手动「路径段=target名」映射 + 设置页输入框 + Xcode 缺省档守卫 + 退化诊断。已按该方案实现并上报（工作区提交 ff243202d），**人工决策后该实现不合回**。
- **2026-12-25 第二轮（自动读取，同样被替代）**：交回分析时曾带「自动读取 .atb-lintest.yml 的 test-plan 与 xctestplan target 清单、再解析 pbxproj fileSystemSynchronizedGroups 按文件夹归属推导」的方向。本轮分析独立复核了证据（cam-media-man 工作区分支的 .atb-lintest.yml `tests: ios → test-plan: cam-media-man-mobile`；Config/cam-media-man-mobile.xctestplan 的 testTargets 为 `cam-media-man-mobileLogicTests` 与 `blackbox-tests`；pbxproj 中 `Tests/iOS` 同步组确实只挂在 cam-media-man-mobileLogicTests 名下），并用 npm `yaml`（ISC）与 `xcode`（Apache-2.0）两个库实测了解析可行——**技术上可行**，但存在真实歧义面（`Apps/Shared` 同步组同时挂在 3 个 target 名下、`Tests/Config` 同时出现在 Package.swift 与 cam-media-manTests 同步组、membershipExceptions 文件级例外等），需要 test-plan 清单限定与逐文件例外处理才能可靠。
- **2026-12-25 人工最终决策（本单现行方案）**：**看板不编造 target，也不解析 Xcode 工程文件**——不新增任务设置手动映射、不读 .atb-lintest.yml 的 test-plan、不解析 pbxproj / fileSystemSynchronizedGroups；解析 Xcode 工程归属由 atb-swift-lint 的 atb-lintest 承接（另立条目），看板只保留并定稿「推导不出时如实退化」。原分析否决「解析 pbxproj」的理由（格式差异大、解析脆弱、维护成本不成比例、读出的 target 不保证在插件任务启用清单内）保留如上作为决策记录；补充证据：自动读取方向技术上可行（两库实测通过），否决理由是人工取舍看板边界——工程归属解析不在看板做，不是做不了。

## 方案（收窄后定稿）

**结论：看板只做「不编造」三件事——退化形态、缺省档守卫、如实诊断；推导档与优先级一律不动。**

1. **退化形态定稿（`i_swiftFilterArg` 唯一拼接点收口）**：target 推导不出（null）时，筛选实参从现行「仅方法名」（类型链丢弃）改为**省略 target 的「类型/方法」形态**：`<类型链>/方法`（类型链 = 按登记文件源码推导的包裹类型链，BUG-20261221-011 口径不变；方法直接在套件类型内时即 `套件/方法`，如 `TransferTests/transferExports`）；类型链也为空（方法定位不到包裹类型）时维持既有「仅方法名」。推导出的 target 有值时实参形态完全不变（`目标.类型链/方法`）。SwiftPM 通道 `--filter` 实参按真实测试 ID 字面量的既有口径不变（「类型/方法」是 ID 的后缀子串，正则子串匹配成立）。
2. **Xcode 缺省档守卫保留（ff243202d 已实现部分原样保留）**：`i_hasXcodeProjectAt(root)`（根下存在 `.xcodeproj` / `.xcworkspace` 的存在性判定，不解析工程内容）保留；缺省档在该判定为真时不产出目录名、如实返回 null。推导档维持四档：Package.swift 声明 → `swiftTargets` → `testDirs` → 缺省约定（仅纯 SwiftPM 生效）。`f_swiftPathTargetOf` 映射档与 `swiftPathTargets` 参数整体撤掉。
3. **如实诊断（替换 ff243202d 的映射指引文案）**：退化形态（实参无 target 头）在零匹配/失败诊断处（`worktree-verification.mjs` 的逐方法零匹配 `f_zeroMatchEntry`、批量结论 `f_swiftBatchVerdictOf`、收口分组 `f_swiftCloseoutGroups` 三处 wiring 保留），指引文案替换为：登记路径未被 Package.swift 声明或任务设置覆盖，看板未推导出该路径的测试 target（Xcode 混合工程不按缺省目录名产出），已按省略 target 的「类型/方法」形态传给 atb-lintest；触发条件保留「实参无 target 头 + 根下有 Xcode 工程文件」（`f_xcodeMappingHintOf` 函数保留、改文案与命名）。文案不得再出现「任务设置映射声明」类指引。

### 跨仓衔接核对（i_swiftFilterArg 与插件 FilterIdentifierParts 的口径比对）

以 atb-swift-lint 插件侧真实解析代码为准（只读，`Plugins/ATBLintest/LintestFilterExecution.swift` 的 `FilterIdentifierParts` 与 `Sources/Checkers/LintestTestCaseMatching.swift` 的 `TestCaseIdentifier`，2026-12-25 读取）：

- **看板现行行为（ff243202d）**：`i_swiftFilterArg` 在 target 为空时返回仅方法名（注释与行为一致——「无 target 仅方法名」，类型链丢弃）。**与本单新方案不符的部分正是这一分支**，开发按本方案改为「类型链仍在」形态。
- **插件对裸方法名的解析**：裸词（不含 `.` `/`）按「先当 target、再当任意 target 下的方法基名」匹配——可执行但跨 target 有歧义（同名方法在两个 target 都存在时由路由器报歧义）。裸方法名能被插件认领，但信息量最低，这是把「仅方法名」升级为「类型/方法」的动机。
- **插件对「省略 target 写法」的解析**：`FilterIdentifierParts` 文档注释明确「target（省略 target 的写法为首段 suite）」；单段头 + 方法片段（`套件/方法`）在插件按 headIsAmbiguous 处理——匹配「suite 首段相同（任意深度）且方法基名相同」的条目，且构建前拦截豁免（「单段头可能是省略 target 的套件名：证据不足，不在构建前拦截」）、Xcode 通道放行认领运行后取证。**`套件/方法` 形态与插件解析口径对得上**。
- **口径差异（跨仓衔接事项，另立条目承接）**：类型链多于一层时（方法在嵌套类型内，如 `套件/内部类型/方法`），插件把头部多段按 `target=首段` 严格解析（`TestCaseIdentifier.headMatches` 对非歧义头要求 `entry.target == 首段`）——「套件/内部类型/方法」会因首段不是真实 target 名而零匹配；而 SwiftPM 通道 `--filter` 是正则子串匹配，「套件/内部类型/方法」反而是能匹配嵌套 ID 的形态。即**「省略 target + 多段类型链」在两个通道的解析口径不一致**，看板本单不代插件解决，如实列出：需 atb-swift-lint 侧另立条目明确多段链省略 target 的解析口径（扩展歧义解析或约定看板只发首段）。cam-media-man 现实场景不受影响——其登记方法都直接在套件类型内（单段头）。
- **裸方法名兜底**：类型链也为空时的仅方法名形态沿既有行为，插件裸词口径可认领，维持不变。

### 已上报实现（ff243202d）的保留与回退清单（供开发执行）

> **实施记录（2026-12-25 开发轮，已按本清单执行完毕）**：12 个文件逐项落实——7 个整体回退文件（task-settings / web app.js / i18n.js / case-routes / commit-store / refine-store / worktree）恢复 01975104e 形态并经 `git diff 01975104e` 逐文件核验一致；lintest-info.mjs 删除 `f_swiftPathTargetOf`、`i_swiftTestTargetOf` 回四档（Xcode 缺省档守卫 `i_hasXcodeProjectAt` 与守卫注释原样保留）、`i_swiftFilterArg` 的 target 为空分支改为「类型链非空输出 `类型链/方法`，链为空才只剩方法名」；worktree-verification.mjs 保留三处零匹配诊断接线并把指引函数改名 `f_omitTargetHintOf`、文案换为本方案第 3 条，`i_closeoutCases` 的 `swiftPathTargets` 参数撤掉；case-run / confirm-store / refine-verification 按清单回退传参并把注释里的退化形态描述更新为「类型/方法」（confirm-store 的「跳过并说明」文字同步改写，不再出现「应为 Tests/<目标名>/…」的缺省口径暗示）；batch.mjs 与 lintest-info.mjs 里两处描述「仅方法名」退化的既有注释同步更新（代码不动，`i_swiftFilterArg` 统一收口）。
> **一处实现偏差（有意，已核验不影响验收）**：指引文案把「登记路径未被 Package.swift 声明或任务设置覆盖」写作「未被包清单声明或任务设置覆盖」——本仓库 lint 规则 `atb-local/no-stack-detection-outside-stack-support`（REQ-20261218-002 SPEC-07）拦截 stack-support 目录以外字符串字面量中的栈清单文件名（含「Package.swift」字样），文案属拦截范围，按「不得调整 lint 规则换取通过」的约束改用同义表述；SC-03 要求的诊断关键词（「未推导出」「省略 target」「Xcode」、不含「映射」）全部满足，函数注释（非字面量、不受规则约束）保留清单文件名本名并注明此约定。
> **验证（工作区实跑）**：`npm run lint` 通过（0 错误 0 警告）；`node --test scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` 4/4（SC-01/02/03 由红转绿、护栏保持绿）；`node --test scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs` 4/4（修订后 SC-03 转绿）；i18n 相关 6 个测试文件 24/24；test-runner-selection 与 ts-cases 两个「testing 分区整对象」既有用例 8/8；test-runner-save 设置页用例 1/1；stack-support 文档抽取一致性用例 13/13。未跑全量（litenvi v2 口径）。


工作区分支 `atb/BUG-20261225-011`，实现提交 ff243202d（上报前保存现场）。逐文件处置（`git diff 01975104e ff243202d -- <file>` 可复核每处改动）：

| 文件 | 处置 | 明细 |
| --- | --- | --- |
| `scripts/lib/stack-support/swift/lintest-info.mjs` | **部分保留 + 一处改行为** | 保留：`i_hasXcodeProjectAt`（新增函数）、缺省档守卫（`if (m && !i_hasXcodeProjectAt(root)) return m[1]; return null;`）及其注释、`i_testOne` 与头部 SPEC-07 注释里「Xcode 混合工程缺省档不产出」的描述。回退：`f_swiftPathTargetOf` 函数整体删除、`i_swiftTestTargetOf` 的映射档与 `swiftPathTargets` 参数删除（回到四档）。改行为：`i_swiftFilterArg` 的 `if (!target) return name;` 分支改为「类型链非空时返回 `类型链.join('/') + '/' + name`，否则返回 name」，并同步该方法与头部注释（退化形态描述）。 |
| `scripts/lib/worktree-verification.mjs` | **保留 wiring、改文案、回退参数** | 保留：`i_hasXcodeProjectAt` 导入、`f_zeroMatchEntry` / `f_swiftBatchVerdictOf` / `f_swiftCloseoutGroups` 三处零匹配诊断的指引 wiring。改文案：`f_xcodeMappingHintOf` 的指引文本换为本方案第 3 条的新文案（函数名可随文案改为如 `f_omitTargetHintOf`）。回退：`i_closeoutCases` 的 `swiftPathTargets` 参数与传参。 |
| `scripts/lib/task-settings.mjs` | **整体回退** | 删除 `f_normalizeSwiftPathTargets`、归一形态的 `swiftPathTargets` 键收录、`f_applyTestingPatch` 的 `swiftPathTargets` 字段与相关注释（回到 01975104e 形态；`testing.swiftPathTargets` 键不再存在）。 |
| `scripts/web/app.js` | **整体回退** | 删除设置页「Swift 路径 → 测试 target 映射」输入框、`#trtSwiftPathTargets` 绑定与提交、相关注释（回到 01975104e 形态）。 |
| `scripts/web/i18n.js` | **整体回退** | 删除「Swift 路径 → 测试 target 映射（可选，逗号分隔）」及其说明两句 EN 词条（回到 01975104e 形态）。 |
| `scripts/lib/case-routes.mjs` | **整体回退** | `f_projectSwiftTesting` 删除 `swiftPathTargets` 读取（回到 testDirs / swiftTargets 两键）。 |
| `scripts/lib/case-run.mjs` | **整体回退** | `i_runCase` / `f_runSwiftCase` 的 `swiftPathTargets` 传参与注释回到 01975104e；注释里退化形态描述随新方案更新为「类型/方法」。 |
| `scripts/lib/commit-store.mjs` | **整体回退** | 删除 `i_declaredSwiftPathTargets` 函数。 |
| `scripts/lib/confirm-store.mjs` | **整体回退** | 删除 `i_declaredSwiftPathTargets` 导入、`f_swiftRuns` 的读取与传参、注释里的映射描述（BUG-20261223-005 既有注释保留；「跳过并说明」的退化说明文字按新形态微调）。 |
| `scripts/lib/refine-store.mjs` | **整体回退** | `i_finishRefineRun` 的 `swiftPathTargets` 传参删除。 |
| `scripts/lib/refine-verification.mjs` | **整体回退** | `f_groupSwiftByTarget` / `i_verifyRefineTests` 的 `swiftPathTargets` 参数、传参与注释回到 01975104e；注释退化形态描述按新方案更新。 |
| `scripts/lib/worktree.mjs` | **整体回退** | `i_declaredSwiftPathTargets` 导入与两处 `i_closeoutCases` 传参回到 01975104e。 |

测试文件处置见 test-cases.md「用例统计」：`swift-xcode-target-mapping-bug-20261225-011.test.mjs` 重命名为 `swift-omit-target-degrade-bug-20261225-011.test.mjs` 并按新预期重写（本轮已改）；`ui/setting/swift-path-targets-mapping-bug-20261225-011.test.mjs` 整文件删除（本轮已删）；`swift-manifest-bug-20261215-017.test.mjs` SC-03 按新退化形态修订（本轮已改，见 test-cases.md 影响清单）。

### 公共接口核对结论

**本单不涉及公共接口变更。** 逐项核对（清单事实源 `arch/stack-public-api.json`）：

- `i_swiftTestTargetOf`、`i_swiftFilterArg`、`i_hasXcodeProjectAt` 是栈目录包内协作函数（i_ 前缀），不在清单 `lintest-info.swift` 契约方法表内，也不在 `lang-router.mjs` 门面导出；修改推导与拼接行为不构成公共接口变更。
- 第一轮方案的任务设置键 `testing.swiftPathTargets` 与设置页字段随方案收窄撤掉，从未合回 dev，不产生清单变更。
- 开发阶段如发现确需新增/修改清单内契约方法或门面导出，须走交回分析补规格，不得自行增加。
- 不引入任何新依赖（yaml / xcode 等解析库属被否决的自动读取方向，不进入清单；licenses.md 无需维护）。

### 界面改动

无（第一轮方案的设置页字段随收窄撤掉；README「界面设计」写明不涉及界面改动，条目目录 ui-demo.html 已删除）。

## 风险与边界

- **退化形态对既有用例的影响**：`i_swiftFilterArg` null-target 分支的行为变更影响既有用例 `swift-manifest-bug-20261215-017.test.mjs` SC-03（唯一断言裸方法名形态的既有用例，反查清单见 test-cases.md）——本轮已随新形态修订；其余 16 个提及退化/零匹配文案或调用 `i_swiftFilterArg` 的测试文件经逐一核查不受影响（核查依据见 test-cases.md 影响清单）。
- **多段类型链的通道口径差异**：见「跨仓衔接核对」——嵌套类型内方法的省略 target 形态在插件 Xcode 通道会被按 target=首段严格解析，跨仓对齐由 atb-swift-lint 侧另立条目承接；本单按协调口径如实记录、不代做、不隐瞒。
- **「类型/方法」形态在同名校验上的弱化**：省略 target 后，同名套件+同名方法在多个计划 target 都存在时，插件按歧义处理（报歧义而非误跑）——比裸方法名（跨 target 同名方法即歧义）更精确，但不如带 target 精确。这是「不编造」的固有代价，诊断与歧义报告由插件如实给出。
- **纯 SwiftPM 工程不受影响**：守卫条件是根下有 Xcode 工程文件；纯 SwiftPM 项目 Package.swift 声明档或缺省档必命中其一（SwiftPM target 必然在清单声明），行为与修复前一致（护栏用例保护）。
- **退化后的实际可达性**：无 target 头的标识在插件侧可认领（Xcode 通道放行认领、运行后取证；SwiftPM 通道正则子串匹配成立），是否零匹配由真实运行结果定性——看板的合同是如实（不产假名 + 诊断说明），不代插件保证执行成功。
- **cam-media-man 的实际解堵**：本单合回后，`Tests/iOS` 登记用例的筛选实参变为 `TransferTests/<方法>`（真实套件名，非目录名），配合插件侧 BUG-20261225-001 已合回的放行认领，合回前验证从「恒零匹配」变为「按真实运行结果定性」；`Tests/macOS` 登记在无任何声明覆盖时同样退化（该工程测试任务未启用 macOS target，零匹配属如实结论）。看板不改 cam-media-man 任何文件。
- 本单不启动模拟器、不直接调用 xcodebuild、不改 atb-swift-lint 与 cam-media-man 两仓任何文件（已按只读口径取证）。
- 未验证项：真实 Xcode 工程端到端（省略 target 标识经 atb-lintest 真正执行 cam-media-man 的用例）未验证——受「不调 xcodebuild、不动下游仓」约束，本单红灯只在看板侧命令构造与诊断层验证；端到端效果待插件侧多段链口径条目与人工在该项目验证。
