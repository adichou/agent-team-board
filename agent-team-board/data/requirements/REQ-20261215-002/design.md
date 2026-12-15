# 设计 — REQ-20261215-002 ATB 支持 Swift 技术栈优化

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

litenvi V2 流程在 Node 项目已走通，但 Swift 项目（SwiftPM 包）在四个核验与运行环节仍按 JavaScript 处理：规格映射只认 code-ref-js 围栏、分析上报按 JS 解析 `.swift` 引用（报「扩展名与语言不符」）、开发上报登记检查不扫 Swift 测试文件、合回前后的关联用例验证只会跑 node --test；另外合回后的全量验证固定执行 npm test，Swift 包没有 package.json，实跑必然失败或空跑。结果：登记了 Swift 用例的条目卡死在分析与合回之间，Swift 技术栈游离在 V2 闭环之外。

服务端引用源码解析（`scripts/lib/case-source.mjs`）与页面「测试用例」页签已由 REQ-20261107-001 支持 Swift 结构扫描，本单不重复建设，只把缺口处的核验与运行环节接上。

## 方案

判定口径：引用块的语言以围栏为准（`code-ref-js` 按 JS、`code-ref-swift` 按 Swift），同一文档多语言并存时按各自语言逐条校验，任一侧错误整次核验拒绝。全部改动落在 ATB 侧核验与运行环节，不改 litenvi、不改 Swift 项目约定。

**开源选型（REQ-20260909-015）**：本单未引入新开源库——Swift 用例运行复用 Swift 工具链自身的 `swift test --filter`，JS 侧沿用既有 espree / ESLint，方法名扫描与过滤表达式构造为项目内纯函数（`scripts/lib/swift-cases.mjs`，无外部依赖）。理由：SwiftPM 的过滤与输出识别是工具链契约，没有更合适的成熟 npm 库承担「按登记方法构造过滤表达式并核对执行记录」这一 glue 职责，引入成本高于自研。未使用开源库，不创建 licenses.md。

### 各环节落点

1. **规格映射识别 code-ref-swift（SPEC-01-1）**：`refine-spec-mapping.mjs` 的围栏正则扩为 `code-ref-(js|swift)`，Swift 引用块与 JS 同样计为规格的用例引用；报错文案同步说明两种围栏。
2. **分析上报按围栏语言核验（SPEC-01-2）**：`refine-verification.mjs` 解析引用块时带出围栏语言，按语言分流——JS 引用照旧走 ESLint + node --test 红灯；Swift 引用解析到「文件 + 唯一方法」即可（无需 Node test()/it() 注册形态），按测试目标分组后真实执行 `swift test --filter`，要求每个登记方法在输出里有 ✘ 执行记录且退出码为 1（有效断言红灯）；✔ 记录、零匹配、编译失败、退出码异常都不算红灯。Swift 不做 ESLint。领取时已有的引用块照旧只解析、不执行、不 lint。
3. **开发上报登记检查识别 Swift（SPEC-01-3）**：`case-registration.mjs` 把适用前提从「清单声明 litenvi-node」扩为「声明 litenvi-node 或 Package.swift 声明 litenvi-swift」（注释剥离后识别）；检查范围在 `scripts/tests/` 的 JS 文件之外，纳入测试目录下有未提交改动的 `.swift` 文件（任务设置 testing.testDirs 声明目录优先，缺省回落 SwiftPM 约定目录 Tests/）；Swift 文件按方法名对照登记清单（`case-source.mjs` 新增 `i_swiftTestMethods`：func 名 test 前缀，或紧邻上一非空行以 @Test 属性开头），未登记的逐条列出文件、方法，宁可多拦不漏放。
4. **合回前后验证运行 Swift 用例（SPEC-02）**：`worktree-verification.mjs` 的 `i_closeoutCases` 返回 JS 与 Swift 两组登记用例；每个测试目标一条 `swift test --filter` 命令（过滤表达式以测试目标限定），同步版与异步孪生同口径；退出码 0 但输出里没有登记方法的执行记录时补记一条失败结论（点名未确认执行的方法），不按退出码放行（SPEC-02-3）。`worktree.mjs` 各调用点（合回前验证、合回后复验的同步/异步共四处）传入任务设置声明的测试目录。
5. **全量验证按技术栈选命令（SPEC-03）**：`batch.mjs` 新增命令选择——项目根有 Package.swift 即 SwiftPM 包：Package.swift 注释剥离后含 atb-lintest 字样（插件声明）用 `swift package --disable-sandbox atb-lintest`，否则 `swift test`；其余项目沿用 npm test（Node 行为不变，命令、时限、留痕字段不变）。swift 命令的输出不是 TAP，不做失败用例解析、不发起失败重跑，按真实退出码留痕；留痕口径（状态、被测提交、日志路径、`atb loop check` 展示、fulltest --rerun 复测与不一致拦截）沿用既有 fulltest 机制，日志头记录实际执行的命令。
6. **合回前验证报告随 doc 组入库**：合回前验证会把验证节写入条目 test-report.md，此前这份系统产出的验证记录不在改动差集里，会被收口兜底闸拦下（验证真实运行的条目合回必失败）。本单在合回改动集合里补入条目目录内当前有差异的 test-report.md，与合回后复验报告的留痕提交同口径。

### Swift 测试目标与过滤表达式

- 测试目标名从登记的测试文件路径推导：任务设置 testing.testDirs 声明的目录优先（目录下第一段即目标名），缺省按 SwiftPM 约定 `Tests/<Target>/<File>.swift`；推导不出目标时过滤表达式退化为仅方法名。
- 过滤表达式为正则（SwiftPM `--filter` 语义），形如 `^(?:AlphaTests/testExample)$`，字面量做正则转义；同一目标的多个方法合并为一条表达式、一条命令。不同目标的同名方法因此得到互不相同的表达式，同名方法不混淆、不合并（SPEC-02-2）。
- 输出识别沿用看板既有口径（与 confirm-store 一致）：`✔ 用例行` / `✘ 用例行` 且行内含登记方法名，才算该方法确实被执行。

## 待确认事项落地结论（对应 README 待确认事项）

1. **「项目明确配置的验证命令」的配置载体**：本单按技术栈缺省命令落地（SwiftPM → atb-lintest / swift test，Node → npm test），未新增任务设置字段；项目级自定义验证命令的配置入口留待后续单独立项。
2. **「具备 atb-lintest」的判定依据**：采用推荐的静态识别——Package.swift 注释剥离后清单文本里出现 atb-lintest 字样（插件 verb 或产品名声明）即认定；清单读不到按无插件处理（走 swift test）。
3. **swift test --filter 的过滤表达式形态**：以 SwiftPM 的正则过滤语义为准，采用「测试目标限定 + 字面量转义」的 `^(?:Target/method)$` 形态（见上节）；同名方法区分与装配断言由 SC-05 覆盖。

## 风险与边界

- **Node 项目不受影响（SPEC-03 异常流程）**：JS 引用的判定分支与 npm test 全量路径保持原样；受改入口（`i_verifyRefineTests` / `i_verifySpecMapping` / `i_checkCaseRegistration` / `i_closeoutCases` / `i_runCloseoutChecks` / `f_runRoundFullTest`）的既有守卫用例（refine-verification-req-20261124-002 等 8 个条目）全部只登记 JS 引用或跑 Node 世界，行为不随本单变化。
- **环境边界**：机器无 Swift 工具链时 swift 命令按启动失败留可定位原因，合回被拒，不伪装成通过；Swift 单用例「运行」按钮、覆盖率报告、每日定时测试、发布前 main 全量测试对 Swift 的现状维持不变（见 test-cases.md「范围边界与不适用通道」）。
- **基线口径**：登记检查的开发基线留存范围是 scripts/tests，Swift 测试文件不在基线里，按「认领时无此文件」把工作区 Swift 测试文件里的方法全部对照登记清单——宁可多拦不漏放。
