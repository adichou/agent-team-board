# 设计 — BUG-20261221-011 修复 ATB 收口复验漏选 Swift Testing suite 内用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。本节为分析阶段的根因分析与方案方向，实现细节以开发阶段更新为准。

## 引入来源（源单）

- 引入来源：REQ-20261215-002（ATB 支持 Swift 技术栈优化，已完成）。该需求引入了「Swift 关联用例按 `swift test --filter` 逐方法执行」的装配，并把过滤实参形态定为「目标.方法」字面量（SPEC-02 系列）；当时的实测（BUG-20261215-015 复现步骤第 5 步）只覆盖了「目标内顶层用例」——真实 ID `目标.方法()` 与该形态恰好一致，于是实参形态的缺陷被掩盖：方法一旦声明在 `@Suite` 类型或 XCTestCase 类内，真实 ID 变为 `目标.类型/方法()`，实参就匹配不上了。单号经 `atb show` 核验真实存在。
- 关联前案：BUG-20261215-015（Swift 关联用例的 swift test --filter 在真实 SwiftPM 包上零匹配，已完成）修的是同一命令的**目标名推导**（Package.swift 声明 → swiftTargets 声明 → 缺省约定）与实参**字面量化**（去掉锚点与正则拼装），其 README 规格里「目标.方法」的表述在 suite 形态下不成立——本单是对该形态的补正，不是对前案结论的推翻：目标推导与字面量口径原样沿用。

## 根因分析

### 过滤实参是怎么拼出来的（现状）

过滤实参的唯一拼装点是 `scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftFilterArg(target, method)`，恒返回 `` `${target}.${method}` ``（目标推导不出时退化为仅方法名）。它只接收目标名与方法名两个入参——**没有任何入口把「方法在源码里被哪些类型包裹」传进来**，所以拼装结果与真实测试 ID 在 suite 形态下必然不一致：

| 声明形态 | SwiftPM 真实测试 ID（`swift test list` 实测） | 现行实参「目标.方法」 | 结果 |
| --- | --- | --- | --- |
| 目标内顶层 `@Test func` | `Target.method()` | `Target.method` | 命中（现行口径唯一成立的形态） |
| `@Suite` struct / class 内 | `Target.SuiteType/method()` | `Target.method` | **零匹配（本 Bug）** |
| 嵌套 `@Suite` | `Target.Outer/Inner/method()` | `Target.method` | **零匹配** |
| extension AppSuite 内 | `Target.AppSuite/method()` | `Target.method` | **零匹配** |
| XCTestCase 类内 | `Target.ClassName/method` | `Target.method` | **零匹配（附带发现）** |

（实测环境：macOS arm64，Apple Swift 6.4.4，swift-tools-version 6.0；最小探针包含上述五种形态逐项跑 `swift test --filter`。零匹配形态一律输出 `warning: No matching test cases were run` 且**退出码 0**——这就是「退出 0 但零匹配」的来源，也是零匹配拦截必须保留的原因。带 suite 链的实参 `Target.SuiteType/method`、`Target.Outer/Inner/method`、`Target.ClassName/method` 实测全部命中；全点号形态 `Target.SuiteType.method` 对 Swift Testing suite 命中、对 XCTestCase 不命中，因此统一规则取「点号接目标、斜杠接类型链与方法」这一种写法。另实测两条边界：ID 用类型名，不用 `@Suite("显示名")` 的显示名；`目标/方法`（斜杠）对顶层 ID 不命中。）

### 谁在调用它（上下文调用链）

- **`i_swiftFilterArg` 的生产调用点**（都受影响，需要拿到类型链）：
  1. `scripts/lib/case-run.mjs`（`f_runSwiftCase` → `f_spawnSwiftFilter`）：看板测试用例卡单跑与「运行整个文件」；
  2. `scripts/lib/worktree-verification.mjs`（`i_runCloseoutChecks` 同步体与 `i_runCloseoutChecksAsync`）：合回前验证与合回后复验——**本 Bug 事发现场**（litenvi-swift BUG-20261221-001 卡 merge-failed 的直接原因）；
  3. `scripts/lib/refine-verification.mjs`（`f_groupSwiftByTarget` 分组后逐方法构造）：`atb refine done` 的 Swift 红灯核验——suite 内 Swift 用例当前根本无法完成红灯核验（零匹配被按「无法核验」拒绝）；
  4. `scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_testOne` 模板：任务设置里的单方法命令模板（经 lang-router 装配）。
- **绕过唯一拼装点的内联重复**：`scripts/lib/batch.mjs` 的 `f_rerunSwiftMethods`（全量失败后的显式重跑，REQ-20261216-012 SPEC-06）自己拼了 `` target ? `${target}.${method}` : method ``——形态与缺陷同源，suite 用例失败后重跑永远零匹配、永远无法翻绿。收编进统一构造（EXPECT-06）。
- **核查后不受影响的相邻通路**（写明依据，不改动）：
  - `confirm-store.mjs`（确认复验 `f_swiftRuns`）：按「目标」整组 `--filter <目标>`——目标是任意形态 ID 的前缀子串，能命中目标下全部用例（含 suite 内），只是范围宽、不精确，既有口径不变；
  - `cron-tasks.mjs`（定时覆盖率失败重跑 `f_rerunSwiftFailures`）：按「仅方法名」过滤——方法名是任意形态 ID 的子串，能命中（探针实测），同名方法有误匹配的精确性弱点但判定以「该方法执行记录 + 退出码」为准，既有口径不变；
  - `i_swiftTestTargetOf`（目标名推导）与 `i_swiftModeOf` / `i_swiftRangeArgsOf`（V1/V2 路由）：BUG-20261215-015 / REQ-20261216-012 已验收口径，原样沿用。

### 为什么是「收口复验」先暴露

登记的 Swift 用例此前都是顶层形态（如 atb-swift-lint），实参恰好命中；litenvi-swift 拆分 LiteUITesting 时首次出现 `@Suite` 内的登记用例（`struct LiteAppTests`），形态缺陷立刻显形。零匹配拦截（REQ-20261215-002 SPEC-02-3）把它拦成验证失败，防止了假通过——所以修复只动「实参怎么拼」，不动「怎么判通过」。

## 方案

**开源选型（REQ-20260909-015）**：本单是 ATB 自有装配逻辑的缺陷修正，评估过无现成开源库可替代（过滤实参构造与 ATB 的登记引用、目标推导、账本观测耦合为自有领域逻辑），无引入；不涉及新依赖与 licenses.md。

**方向**（实现以开发阶段为准，规格边界见 README EXPECT-01～06）：

1. **类型链来源**：Swift 栈补一个「从测试源码推导方法包裹类型链」的解析能力——沿方法声明处向外逐层收集 struct / class / actor 等类型名，`extension 某类型` 归属该类型后继续向外收集；复用既有注释与字符串感知的结构掩码扫描（`code-scan` / Swift 栈 `code-parser`），不引入编译期依赖。`@Suite` 显示名、泛型参数不参与链。
2. **构造口径**：`i_swiftFilterArg` 扩展为可携带类型链（无链时行为不变）：有链时返回 `目标.T1/T2/…/方法`，无链时返回现行 `目标.方法`，目标推导不出时维持仅方法名。不加锚点、不转义正则元字符、不带 `()`（沿用 BUG-20261215-015 字面量口径）。
3. **调用点接线**：第 1 节列出的四个 `i_swiftFilterArg` 调用点与 `batch.mjs` 内联拼装点全部改为携带类型链的统一构造；合回验证与分析核验的按目标分组改为「按目标 + 每方法带链」携带（`i_closeoutCases` / `f_groupSwiftByTarget` 现在只存方法名集合，链要跟方法走，同目标不同链的同名方法才不会互相污染）；case-run 单跑读登记文件源码、整文件跑已读源码，均可就地取链。
4. **判定与拦截不动**：零匹配拦截（`f_swiftZeroMatch` / `i_swiftRangeExecuted` / `i_swiftCaseExecuted`）、V1/V2 路由、逐方法一条命令、退出码口径全部保持。

## 实施记录（开发阶段，2026-12-21）

按上述方向实现，改动全部在 `scripts/lib/`，无新依赖：

- **类型链解析**（`scripts/lib/stack-support/swift/lintest-info.mjs`）：
  - `i_swiftTypeChainOf(source, method)`：注释与字符串感知掩码（复用 `code-scan.mjs` 的 `i_maskStructure`）+ 方法声明定位（复用 `i_scanDeclarations`，与 code-parser 同源、无第二套扫描）；方法声明处向外按花括号配对收集 struct / class / actor / enum / extension 声明名——类型声明头花括号按类型名入栈，方法体 / 闭包等其余花括号按 null 占位，配对不串层；extension 入栈其归属类型名；`@Suite` 显示名与泛型参数天然不进链（只取声明名）。返回最外层在前的类型名数组；顶层用例返回 `[]`；方法不唯一或找不到（与 locate 唯一性口径一致）返回 `null`。
  - `i_swiftChainOf(root, relFile, method)`：读登记文件源码的包装（文件不可读返回 `null` 退化）。
  - `i_swiftMethodChainsOf(root, methods)`：重跑通路（batch）没有登记文件信息，按 Package.swift 声明的测试 target 目录（缺省 `Tests/`）递归扫描 `.swift` 源码逐方法推导；同一方法在不同文件命中不一致的链视为歧义置 `null`（退化既有形态）。
  - `i_swiftFilterArg(target, method, chain)`：扩展第三参——有链返回 `目标.T1/T2/…/方法`，无链（`null` / `[]`）与原行为完全一致，无目标维持仅方法名。
- **五个构造点接线**（全部收编统一构造，无第二套拼接）：
  1. `case-run.mjs` `f_runSwiftCase`：单跑定位成功后读登记文件源码、整文件跑沿用已读源码，逐方法 `i_swiftTypeChainOf` 取链；
  2. `worktree-verification.mjs`：`i_closeoutCases` 的 swift 组结构从「方法名集合（methods Set）」改为「方法名 → 链的 Map（chains）」，链在收集时按登记文件一次推导；同步 `i_runCloseoutChecks` 与异步 `i_runCloseoutChecksAsync` 两体遍历 chains 构造实参（零匹配拦截、逐方法一条命令口径不变）；
  3. `refine-verification.mjs`：`f_groupSwiftByTarget` 的 methods 改为 `{ name, chain }` 清单（链在分组时按登记文件推导），红灯核验执行体按带链实参执行；
  4. `lintest-info.mjs` `i_testOne` 模板：经 `i_swiftChainOf` 取链（任务设置 testOne 命令来源）；
  5. `batch.mjs` `f_rerunSwiftMethods`：原内联拼 `` target ? `${target}.${method}` : method `` 收编为 `i_swiftFilterArg(target, method, chains.get(method))`，链经 `i_swiftMethodChainsOf` 推导。
- **确认复验与定时重跑不改**（与方案核查结论一致）：`confirm-store.mjs` 按目标整组过滤、`cron-tasks.mjs` 按仅方法名过滤，均不经 `i_swiftFilterArg`，行为不变。
- **既有用例修订落地**：README 验收标准第 2 条清单中，`swift-filter-bug-20261215-015` / `swift-mode-routing-req-20261216-012` / `case-run-swift-bug-20261215-018` / `swift-run-coverage-req-20261216-012` 四个文件的带链断言在分析阶段登记红灯时已随修订提交进 dev（工作区检出即带）；`swift-manifest-bug-20261215-017` 的护栏用例「单行声明含嵌套 product 时仍取声明名」属认领时刻已有的已确认用例——其精确相等断言（`AlphaTests.方法`）与修复后的带链实参（`AlphaTests.suite/方法`）冲突，开发阶段改它被上报的用例保护检查拦下，已恢复到认领时版本并按流程交回分析阶段修订（该用例在本单实现下预期为红，修订动作即 design「用例影响」表既定的「等值断言改为带链新形态」，非改标准换通过）。
- **验证记录**（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-011`，2026-12-21）：
  - 本单 6 例红灯用例实现前实测全红（ERR_ASSERTION，与 test-cases.md 留痕一致），实现后全绿：`node --test scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`（5 pass）+ `node --test scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs`（1 pass）。
  - 受影响既有用例（4 文件已修订）全绿：`swift-filter-bug-20261215-015` / `swift-mode-routing-req-20261216-012` / `case-run-swift-bug-20261215-018` / `swift-run-coverage-req-20261216-012`。
  - `swift-manifest-bug-20261215-017`：开发阶段曾修订护栏断言并验证全绿（4 pass），上报被用例保护拦下（该护栏是认领时刻已有的已确认用例，开发无权改）——已恢复认领时版本，恢复后该文件 4 例中 1 例红（护栏断言仍断「AlphaTests.方法」旧形态，与本单带链实现冲突，即「用例影响」表既定的待修订点）；修订已交回分析阶段处理，其余 3 例（SC-01/02/03）不受影响保持绿。交回分析轮已完成修订（2026-12-21，refine-20）：护栏等值断言改为带链形态 `AlphaTests.ATBLintestNoLitenviCleanupInTestTests/tupleInjectionRequiresRevocation`（仍为精确相等，判别力不变），修订后该文件 4 例全绿。
  - 核查不受影响用例保持通过：`swift-stack-req-20261215-002`、`swift-confirm-reverify-req-20261216-012`、`swift-scheduled-run-req-20261216-012`、`swift-review-coverage-bug-20261215-019`、`swift-release-maintest-req-20261216-012`、`stack-support-doc-req-20261216-002`（文档示例核对不含旧实参形态，无需同步）。
  - 全部关联用例一次复跑：7 文件 29 例全过，退出码 0。
  - 界面用例稳定性复核（SC-06，v2 要求）：单跑循环 10 次全部通过；与相邻同族文件 `case-run-swift-bug-20261215-018` 并行跑一次（同轮 `node --test` 7 例全过）。
  - `npm run lint`：0 错误 0 警告（`eslint . --max-warnings 0` 退出码 0）。
  - 交回分析轮复核（2026-12-21，refine-20）：护栏断言修订后 `swift-manifest-bug-20261215-017` 4 例全绿；关联用例 7 文件 29 例复跑全过（本单两文件 6 例 + 修订后 015 / 017 / mode-routing / case-run-swift / run-coverage）；核查不受影响文件（`swift-stack-req-20261215-002`、`swift-confirm-reverify-req-20261216-012`）11 例全过；`npm run lint` 0 错误 0 警告。
  - 上报前停放现场复验（2026-12-21，dev-24，run-20261221-1339）：确认工作区现场为「实现 + 分析轮修订的护栏断言」（`swift-manifest-bug-20261215-017.test.mjs` 未提交差异即修订后的带链等值断言 `AlphaTests.ATBLintestNoLitenviCleanupInTestTests/tupleInjectionRequiresRevocation`，与实现匹配）；复跑全部关联用例与护栏 9 文件 40 例全过（本单 6 例 + 受影响既有 5 文件含修订后护栏 + 核查不受影响 2 文件），退出码 0；`npm run lint` 0 错误 0 警告。
  - 未跑全量 `npm test`（v2 口径：lint + 本单关联用例；README 验收标准第 4 条的全量回归由收口合回验证与发布流程承接）。
  - 真实 SwiftPM 命中复验（README 验收标准第 3 条，人工项）：未执行——仓库内用例经 swift 命令边界承接（账本观测实参形态）；litenvi-swift 受影响工作区 `BUG-20261221-001` 的复工与真实工具链复验属人工范围，本单不代为复工。

## 用例影响与既有用例反查

按被改入口（`i_swiftFilterArg` 及其全部调用点）反查测试树的全部调用痕迹，逐例核查结论（修订动作在开发阶段随实现落地；本单新增红灯用例清单见 test-cases.md）：

| 测试文件 | 受影响用例与断言点 | 是否受影响 | 修订动作及原因 |
| --- | --- | --- | --- |
| `scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs` | SC-01～04：`arg.includes('目标.方法')` 与「字面量无斜杠」正则 `/^[A-Za-z0-9_.()]+$/` | 受影响（样例方法都在 `struct` 内，修复后实参变为 `目标.suite/方法`） | 断言改为带链新形态（含斜杠的字面量正则）；该单规格里的「目标.方法」表述按本单 README EXPECT-01 补正 |
| `scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs` | 断言 `arg === '目标.方法'` 精确相等（两处） | 受影响（样例方法在 `struct` 内） | 等值断言改为带链新形态（已落地：SC-01/02 断言随首轮分析修订，护栏断言经交回分析轮修订） |
| `scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` | SC-02 变体① `argv.includes('DemoTests.testExample')`；SC-04 重跑断言 `rerunArgs.includes('DemoTests.testSave' / 'DemoTests.testDelete')`（batch 内联构造点） | 受影响 | includes 断言改为带链形态；SC-04 恰好守护本单 EXPECT-06 的重跑构造点 |
| `scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs` | SC-01 `argv deepEqual ['test','--filter','ATBSwiftLintTests.testSave']`；SC-02/SC-03 命令文本与实参 includes；SC-03/SC-04 响应表按键 `目标.方法` | 受影响（样例方法在 `struct ExampleTests` 内） | 实参与响应表按键改为带链形态；零匹配（SC-02）、部分失败可定位（SC-04）、定位失败不执行（SC-05）等判定断言不变 |
| `scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs` | 范围实参 `includes('ATBSwiftLintTests.testSave')` 与响应表按键 | 受影响（同上） | 实参与按键改为带链形态；覆盖率路由断言不变 |
| `scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs` | 断言「发起过 --filter 调用」「实参 includes('AlphaTests')」等宽松断言（样例 struct 名与目标同名） | 预计不受影响 | 实现后复跑核对；`AlphaTests.AlphaTests/testExample` 仍 includes('AlphaTests') |
| `scripts/tests/ui/tasks/swift-confirm-reverify-req-20261216-012.test.mjs` | 断言确认复验实参 `['test','--filter', 目标]`（按目标整组） | 不受影响 | 无动作；确认复验按目标过滤的口径不变（见根因分析核查结论） |
| `scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs`、`swift-review-coverage-bug-20261215-019.test.mjs`、`swift-release-maintest-req-20261216-012.test.mjs` | 断言 build / `--enable-code-coverage` / 插件全量路由，不涉及逐方法过滤实参 | 不受影响 | 无动作 |
| `scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` | 引用 `i_swiftFilterArg` 的文档示例核对 | 待实现时核对 | 若示例展示实参形态则随新形态同步 |

## 风险与边界

- **边界形态不覆盖**（列入 test-cases.md 未覆盖范围）：泛型 suite（`struct Suite<T>`）的类型链写法与真实 ID 形态未实测，构造规则对「声明的类型名」原样取用，泛型参数是否出现在 ID 未验证；`@Test` 参数化用例（同一方法多个变体）的 ID 变体形态未验证——两者出现时按「实参是 ID 子串即命中」的既有语义大概率仍命中，留待真实项目遇到时按实测补正。
- **同名方法的精确性**：带链后同目标不同 suite 的同名方法实参互不相同，精确性优于现状；同目标同 suite 链的同名方法（同一类型重载不可能，跨文件 extension 同类型）ID 本身相同，SwiftPM 会一起执行——与真实 ID 语义一致，不是本单缺陷。
- **旧文档表述**：BUG-20261215-015 等已归档条目 README 里的「目标.方法」形态描述不回改（历史留痕）；本单 README/design 已写明承接关系。
- **真实 SwiftPM 复验**：本单仓库内用例经 swift 命令边界承接（账本观测实参形态）；「真实工具链命中」的验收在 litenvi-swift 受影响工作区由人工 / 开发按 README 验收标准第 3 条复验——这与 BUG-20261215-015 的验收口径一致。
- **恢复现场**：litenvi-swift BUG-20261221-001 的工作区停在 merge-failed，属人工复工范围；本单不代为复工，只在验收标准里写明复验路径。
