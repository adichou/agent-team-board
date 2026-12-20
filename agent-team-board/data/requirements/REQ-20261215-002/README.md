# REQ-20261215-002 ATB 支持 Swift 技术栈优化

- 状态：submitted（待人工接受）
- 创建：2026-12-15T00:13:04.736Z

## 描述

## 背景

ATB 的 V2（litenvi 测试驱动）流程在 Node 项目已经走通：AI 分析登记红灯用例、开发上报核对登记、合回前后跑关联用例、合回后自动发起全量测试。这套流程对 Swift 项目不可用：

- atb-swift-lint（SwiftPM 包，根目录 Package.swift 声明 ATBLintest 命令插件）的 REQ-20261215-002 已通过完整 atb-lintest（56 项 Swift 用例），分析上报在条目 test-cases.md 里登记了 Swift 测试方法引用，但看板未能合回——合回前验证把引用里的 `.swift` 文件按 JavaScript 解析，直接报「扩展名与语言不符」，整单卡在合回。
- 规格映射核验只识别 `code-ref-js` 围栏（refine-spec-mapping 的围栏正则写死 `code-ref-js`）；Swift 侧分析上报只能把 Swift 文件引用写成 `code-ref-js` 围栏来通过规格映射，进一步加剧「语言与扩展名不符」。
- 另见 atb-swift-lint 的 BUG-20261214-001：合回后 ATB 自动发起的全量验证固定执行 `npm test`，Swift 包没有 package.json，实跑结果为 npm error Missing script: "test"——看板上留痕的是「失败」，但没有任何 Swift 用例被执行。

相关代码位置：规格映射 `scripts/lib/refine-spec-mapping.mjs`（围栏正则 `CODE_REF_FENCE_RE` 只认 code-ref-js）；分析上报核验 `scripts/lib/refine-verification.mjs`（只匹配 code-ref-js 块、按 `lang: 'js'` 解析、node --test 执行）；开发上报登记检查 `scripts/lib/case-registration.mjs`（只认 code-ref-js 围栏、只扫 `.js/.mjs/.cjs` 文件）；合回前后关联用例 `scripts/lib/worktree-verification.mjs`（`i_closeoutCases` 按 `lang: 'js'` 解析、`i_runCloseoutChecks` 只会构造 node --test）；合回后全量测试 `scripts/lib/batch.mjs`（`f_runRoundFullTest` 固定 npm test）。服务端的引用源码解析 `scripts/lib/case-source.mjs` 已支持 Swift（结构扫描），页面「测试用例」页签对 code-ref-swift 的源码展示也已支持——缺口集中在上面几处核验与运行环节。

## 痛点

- **Swift 条目卡死在流程里**：登记了 Swift 用例的条目，规格映射判「没有用例引用」，合回前验证报「扩展名与语言不符」，分析上报与合回都无法完成，只能人工绕过或放弃看板流程。
- **引用了也等于没登记**：登记检查与合回验证对 `.swift` 测试文件视而不见——Swift 引用即使写对语言围栏也无人校验、无人执行，形成「假登记」「假通过」。
- **全量验证跑错命令**：Swift 包根执行 npm test 必然失败或空跑，看板留痕的不是 Swift 用例的真实结果；发布与下一轮开发据此做出的判断不可信。
- **结果**：litenvi-swift 项目（真实存在，如 atb-swift-lint、litenvi-swift）游离在 V2 流程之外，Swift 技术栈无法享受与 Node 项目同等的 AI 分析、开发、合回与验证闭环。

## 规格

### 正常流程

1. **SPEC-01 支持 Swift 用例引用。** 分析、开发上报和规格映射识别 code-ref-swift，保留测试文件与方法的对应关系。支持同一条目中的合法多语言引用，按各自语言校验。
   - **SPEC-01-1 规格映射识别 code-ref-swift。** 前置：条目 README「规格」节列出带编号规格，用例文档对应规格条目内写 code-ref-swift 引用块（path 为项目内相对 `.swift` 路径、method 为该文件中唯一方法名）。操作：AI 分析上报（refine done）或开发上报触发规格映射核验。预期：该引用块与 code-ref-js 同样计为该规格的用例引用，映射核验不因围栏语言为 swift 而报「没有用例引用」。
   - **SPEC-01-2 分析上报按围栏语言核验。** 前置：本轮领取后登记的 code-ref-swift 引用指向存在且方法唯一的 `.swift` 文件（Swift 方法无需 Node test()/it() 注册形态）。操作：refine done。预期：引用解析到「文件 + 方法」；本轮新登记的 Swift 用例按 Swift 运行器真实执行并要求有效断言红灯，不做 ESLint；领取时已有的引用块照旧只解析、不执行、不 lint。
   - **SPEC-01-3 开发上报登记检查识别 code-ref-swift。** 前置：litenvi 生效（V2）的 SwiftPM 项目，任务设置 testing 分区声明了测试目录（testDirs）。操作：开发在工作区新增未登记的 Swift 测试方法后执行 atb report。预期：上报被拦下，逐条列出来自 `.swift` 文件的未登记用例（文件、用例名、方法）；以 code-ref-swift 登记到条目用例文档后放行。
   - **SPEC-01-4 多语言引用并存按各自语言校验。** 前置：同一用例文档同时登记 code-ref-js 与 code-ref-swift 引用。操作：refine done。预期：JS 引用按 ESLint + node --test 核验，Swift 引用按 Swift 运行器核验，互不干扰；任一侧引用错误（如 Swift 方法不存在）整次核验拒绝并逐条报错，不得因另一侧合法而放行。
   - **SPEC-01-5 引用错误按语言报错。** 前置：code-ref-swift 引用的 path 指向非 `.swift` 文件，或 code-ref-js 引用的 path 指向 `.swift` 文件。操作：refine done。预期：报「扩展名与语言不符」并列出文件与语言；方法缺失或不唯一按各语言现有口径报「未找到方法」「方法不唯一」。

2. **SPEC-02 支持合回前与合回后的 Swift 关联用例。** SwiftPM 项目根据登记的 Swift 测试方法运行 swift test --filter，支持同名方法的可定位区分。验证真实发现并执行了目标用例，空匹配、编译失败或断言失败应有可定位诊断。
   - **SPEC-02-1 Swift 关联用例真实运行。** 前置：条目用例文档登记 code-ref-swift 引用，项目根有 Package.swift。操作：合回（上报自动收口或 atb loop mergeback）触发合回前验证；已合入条目经「确认并继续 / 重新核验」触发合回后复验。预期：登记的 Swift 用例按 swift test --filter 真实执行（每个测试目标一条命令，过滤表达式以测试目标限定），不再按 JavaScript 解析 `.swift` 文件；输出核验确认登记方法确实被执行；退出码与输出按现有口径记入验证记录（test-report 的合回前验证 / 合回后复验段与运行日志）。
   - **SPEC-02-2 同名方法可定位区分。** 前置：不同测试目标中存在同名 Swift 测试方法且均已登记。预期：各方法生成带测试目标限定的过滤表达式（互不相同），分别核验执行，同名方法不混淆、不合并。
   - **SPEC-02-3 异常可定位诊断。** 预期：swift test 空匹配（输出中没有登记方法的执行记录）不得按退出码 0 判通过；编译失败、断言失败均判验证失败；失败原因包含可定位信息（登记方法名、测试目标名或编译 / 断言错误输出），能照着找到问题。

3. **SPEC-03 按项目技术栈执行全量验证。** 优先使用项目明确配置的验证命令。具备 atb-lintest 的 Swift 包可用 swift package --disable-sandbox atb-lintest，普通 Swift 包使用 swift test。将真实退出码与输出记录到看板，保留 Node 项目的现有行为。
   - **SPEC-03-1 具备 atb-lintest 的 SwiftPM 包。** 前置：项目根 Package.swift 声明了 atb-lintest 命令插件（如 atb-swift-lint）。操作：合回后 ATB 自动发起的全量验证，或 atb loop fulltest --rerun 显式复测。预期：执行 swift package --disable-sandbox atb-lintest，不执行 npm test。
   - **SPEC-03-2 普通 SwiftPM 包。** 前置：项目根 Package.swift 未声明 atb-lintest。预期：全量验证执行 swift test，不执行 npm test。
   - **SPEC-03-3 真实结果留痕与复测。** 预期：全量验证的通过 / 失败 / 启动失败状态、被测提交与日志路径按现有 fulltest 留痕口径可查（atb loop check），日志原文含真实输出；真实失败可经 atb loop fulltest --rerun 复测并以新结果留痕，申报结果与真实结果不一致时留痕被拒、loop 不放行。

### 异常流程

- **引用错误（覆盖 SPEC-01-5）**：引用块 JSON 无效、path 越出项目根、文件缺失、方法不存在或不唯一、扩展名与语言不符——分析上报逐条列出错误并拒绝完成，错误信息指向具体引用块；开发上报登记检查把定位不到的引用按未登记处理，不冒充登记。
- **Swift 用例执行异常（覆盖 SPEC-02-3）**：swift test 零匹配、编译失败、断言失败、命令无法启动（如机器无 Swift 工具链）——合回前验证失败并留可定位原因，合回被拒，排除故障后重新合回可重试；不把启动失败、超时或空匹配伪装成通过。
- **全量验证异常（覆盖 SPEC-03-3）**：swift 命令启动失败按 start-failed 留痕，重新 atb loop mergeback 可重试发起；真实失败按 failed 留痕，待处理与合回清单保留，处置后归档。
- **Node 项目不受影响（覆盖 SPEC-03）**：有 package.json 且无 Package.swift 的项目继续执行 npm test，命令形态、时限、重跑与留痕字段不变（既有全量测试护栏用例继续覆盖，本单不改动其行为）。

### 界面设计

#### 界面展示

本单不涉及界面改动：规格映射、分析上报、登记检查、合回验证与全量验证都是 CLI 与服务端核验行为，结果经既有展示面呈现（test-report 的验证段按「命令 + 退出码 + 输出」通用格式展示，atb loop check 按 fulltest 字段展示）——Swift 命令进入这些通用展示即可，无需新增页面控件或布局，故不提供 ui-demo.html。

### 验收标准

- 用带 SPEC 编号和 code-ref-swift 的 SwiftPM 夹具走通规格映射、分析上报、开发上报、合回前验证及合回后全量验证，命令账本与留痕显示所登记的 Swift 用例实际执行。
- 覆盖 Swift 合法引用、错误扩展名、未知方法、零测试匹配、编译失败、测试失败及通过的对照；多语言并存按各自语言校验；同名方法在不同目标中分别可定位执行。Swift 项目不会再走 npm test，Node 项目继续正常验证。
- 用真实的 atb-swift-lint REQ-20261215-002 核对分析上报、开发上报与合回重试入口，确认原有「扩展名与语言不符」阻塞已消失，合回后全量验证执行 swift 命令并留真实结果。

## 待确认事项

1. **「项目明确配置的验证命令」的配置载体**：现有任务设置 testing 分区只有 testDirs / swiftTargets / scheme / destination / pythonCommand，没有「全量验证命令」字段。本单先按技术栈缺省命令落地（SwiftPM → atb-lintest / swift test，Node → npm test）；项目级自定义验证命令的配置入口待设计确认后另行登记或并入本单开发。
2. **「具备 atb-lintest」的判定依据**：按 Package.swift 的插件产品声明识别（推荐，静态可查）还是运行时探测，待开发阶段确认。
3. **swift test --filter 的过滤表达式形态**：以真实 SwiftPM 对目标限定过滤的语义为准（同名方法区分依赖它），开发阶段用真实 atb-swift-lint 包核对。
