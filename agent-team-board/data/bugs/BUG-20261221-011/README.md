# BUG-20261221-011 修复 ATB 收口复验漏选 Swift Testing suite 内用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261215-002（引入了 Swift 关联用例的 `swift test --filter` 逐方法范围入口与「目标.方法」过滤实参形态；suite 内用例的真实测试 ID 带 suite 链，该形态匹配不到。BUG-20261215-015 修的是目标名推导与字面量化，没有覆盖「方法被类型包裹」这一形态）
- 创建：2026-12-21T10:16:42.737Z

## 现象

litenvi-swift 的 LiteUITesting 拆分收口失败。ATB 生成 LiteUITests.testLaunchWithoutTasksAllowsOmittingAssertion，SwiftPM 实际标识为 LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion()，导致退出 0 但零匹配。修复过滤器，精确支持目标内顶层、suite 与嵌套 suite 用例；保留零匹配拦截，并在受影响工作区验证真实 SwiftPM 执行。

（以上是登记时的现象描述。以下为分析阶段已核实的事实。）

**根因一句话**：ATB 给每个登记的 Swift 方法拼的过滤实参是「目标.方法」，它只能命中「目标内顶层用例」（真实测试 ID 就是 `目标.方法()`）；方法只要被 `@Suite` 类型（或 XCTestCase 类）包裹一层，真实 ID 就变成 `目标.类型/方法()`，目标与方法名之间多了类型名和斜杠，字面量对不上，SwiftPM 一条用例都不跑，还以退出码 0 结束。ATB 的零匹配拦截（REQ-20261215-002 SPEC-02-3）正确识别出「命令退出码 0 但登记方法没有执行记录」，判验证失败——拦截本身工作正常，所以表现为收口被拒，而不是假通过；但通过与否取决于一个从未在 suite 形态下成立过的实参形态，用例越好越永远跑不起来。

**真实留痕**（2026-12-21，项目 litenvi-swift）：BUG-20261221-001「拆分 LiteUITesting，修复链接 LiteUI 的 App 冷启动崩溃」的条目工作区 `litenvi-swift-worktrees/BUG-20261221-001` 停在 merge-failed，原因原文：「合回前验证失败：swift test --filter LiteUITests.testLaunchWithoutTasksAllowsOmittingAssertion 零匹配：登记方法 testLaunchWithoutTasksAllowsOmittingAssertion 未在输出中确认执行（命令退出码 0）；请核对测试目标与方法名登记」。该项目的测试代码（`Tests/Library/LiteUITests/LiteAppTests.swift`）正是 `@Suite("LiteUI 的 App 托管", .serialized) struct LiteAppTests` 内的 `@Test func testLaunchWithoutTasksAllowsOmittingAssertion()`——方法在 suite 里，实参形态对不上真实 ID。

**影响面**（按构造「目标.方法」实参的生产入口反查，详见 design.md 调用链一节）：

- 受影响（实参形不匹配 suite 内用例，零匹配判失败）：合回前验证与合回后复验（`worktree-verification` 同步 / 异步两体，本 Bug 事发现场）、分析红灯核验（`refine-verification`，suite 内 Swift 用例的红灯核验会以「输出没有用例执行记录」被拒）、看板测试用例卡单跑与整文件运行（`case-run`）、全量失败后的显式重跑（`batch` 内联拼的同形实参，suite 用例的失败永远无法靠重跑翻绿）、任务设置模板 `testOne`。
- 核查后不受影响（写明依据）：确认复验按「目标」整组过滤（子串能命中目标下所有 ID，只是不精确）；定时覆盖率失败重跑按「仅方法名」过滤（方法名是任意形态 ID 的子串，能命中，仅同名方法精确性弱，既有口径不变）。
- 附带发现（同一根因，同一规则自然覆盖）：XCTestCase 类方法的真实 ID 是 `目标.类名/方法`（无括号），现行「目标.方法」同样零匹配——本机 Swift 6.4.4 实测。本单一并纳入规格（见 EXPECT-04），不新增独立改动。

## 复现步骤

前置：本机 Swift 6.4.4（swift-tools-version 6.0 实测；6.4.2 的命中结论见 BUG-20261215-015 复现步骤第 5 步，两版本一致）；一个 SwiftPM 包，测试目标 `LiteUITests`，测试文件里声明 `@Suite("LiteUI 的 App 托管", .serialized) struct LiteAppTests`，内含 `@Test func testLaunchWithoutTasksAllowsOmittingAssertion()`（litenvi-swift 真实形态）；ATB 条目以 `code-ref-swift` 登记该方法。

1. 在包根目录执行 `swift test list | grep testLaunch`，确认真实测试 ID 为 `LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion()`（目标.套件/方法()）。
2. 触发 ATB 合回（`atb loop mergeback` 或上报后收口），观察合回前验证发出的命令：`swift test --filter LiteUITests.testLaunchWithoutTasksAllowsOmittingAssertion`（实参是「目标.方法」，缺 suite 链）。
3. 该命令输出 `warning: No matching test cases were run`，**退出码 0**，没有任何用例执行记录——最小对照：同一包上把实参换成 `LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion`（带 suite 链）即命中执行并通过（本机探针包实测，实测命中表见 design.md）。
4. ATB 零匹配拦截补记失败结论，合回前验证判失败，条目卡 merge-failed（litenvi-swift BUG-20261221-001 的实际结局，原因原文见「现象」一节）。
5. 分析红灯核验同路径可复现：`atb refine done` 核验 suite 内 Swift 用例的红灯时发出同形实参，输出没有用例执行记录，被以「无法核验……输出中没有用例的执行记录（可能零匹配或编译失败）」拒绝。

## 期望行为

按验收口径拆成六条预期行为（EXPECT 编号供用例文档与场景登记引用）。核心口径一句话：**过滤实参按「登记方法在源码里的包裹类型链」构造——有包裹类型时实参形如 `目标.最外层类型/嵌套类型/…/方法`，无包裹类型时保持现行 `目标.方法`**。实测该形态对四种声明形态（顶层、suite、嵌套 suite、XCTestCase）都能命中真实 ID；`@Suite` 的显示名（如「LiteUI 的 App 托管」）不进 ID，类型链一律取类型名；extension 里声明的用例归属所属类型（`extension AppSuite` 内的用例 ID 是 `目标.AppSuite/方法()`，实测）。

- **EXPECT-01 suite 内用例的过滤实参带 suite 链**：登记的 Swift 方法声明在某个类型（`@Suite` 标注的 struct / class / actor 等）内时，`swift test --filter` 的实参为 `目标.类型名/方法`——目标名与最外层类型名用点号连接、类型名与方法名用斜杠分隔，不带 `()`、不加 `^ $` 锚点、不转义正则元字符（沿用 BUG-20261215-015 的字面量口径）。实测命中真实 ID `目标.类型名/方法()`。【前置环境】SwiftPM 包测试目标 `LiteUITests`（Package.swift 声明），`Tests/Library/LiteUITests/LiteAppTests.swift` 内 `@Suite struct LiteAppTests` 带 `@Test func testLaunchWithoutTasksAllowsOmittingAssertion()`。【系统触发】合回前验证、合回后复验、分析红灯核验、看板单跑 / 整文件运行构造过滤命令。【预期结果】发出的实参恰为 `LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion`，真实 SwiftPM（或等价账本观测）确认该方法执行。【边界】类型链取类型名，不取 `@Suite("…")` 显示名；同一目标内不同 suite 的同名方法因链不同而实参互不相同，不再混淆。
- **EXPECT-02 嵌套 suite 用例的过滤实参带完整类型链**：方法声明在嵌套类型内（`struct 外层 { struct 内层 { @Test func … } }`）时，实参为 `目标.外层/内层/方法`——最外层类型与目标用点号连接，其余层级与方法名用斜杠连接。实测命中真实 ID `目标.外层/内层/方法()`。【前置环境】测试文件声明两层嵌套类型各带用例。【系统触发】同 EXPECT-01。【预期结果】发出的实参恰为 `目标.外层/内层/方法` 并确认执行。【边界】类型链沿方法声明处向外逐层收集；extension 内声明归到所属类型后再逐层收集。
- **EXPECT-03 目标内顶层用例保持现行形态（护栏）**：方法没有被任何类型包裹（目标内顶层 `@Test func`）时，实参保持 `目标.方法`——该形态实测命中顶层真实 ID `目标.方法()`，是 REQ-20261215-002 / BUG-20261215-015 已验收口径，不因本单改变。【边界】`目标/方法`（斜杠）实测不命中顶层 ID，不得改用；退化场景（目标推导不出）仍按既有口径退化为仅方法名。
- **EXPECT-04 XCTestCase 类方法同规则覆盖**：方法声明在 XCTestCase 子类内时，按同一包裹类型链规则构造实参 `目标.类名/方法`。实测命中 XCTest 真实 ID `目标.类名/方法`（无括号；全点号形态 `目标.类名.方法` 实测不命中，因此统一规则必须用「点号接目标、斜杠接类型链与方法」这一种写法）。【前置环境】测试文件声明 `final class 某某Tests: XCTestCase { func test 某某() }`。【系统触发】同 EXPECT-01。【预期结果】发出的实参恰为 `目标.类名/方法` 并确认执行。【边界】本单只统一实参构造，不区分 Swift Testing 与 XCTest 的运行时差异；识别「方法属于哪个类」沿用源码结构扫描，不引入编译期信息。
- **EXPECT-05 推导退化与零匹配拦截口径不变（护栏）**：方法声明处读不出包裹类型链时按 `目标.方法` 构造、目标推导不出时按仅方法名构造（既有退化口径，BUG-20261215-015 EXPECT-04）；「退出码 0 但输出无登记方法执行记录判失败」的零匹配拦截原样保留，不因实参形态修正而放松；V1 / V2 的范围入口路由（`swift test --filter` / `swift package --disable-sandbox atb-lintest --filter`）不变。【边界】退化实参同样要求命中并确认执行，零匹配照旧判失败；源码不可读（文件缺失）时按登记引用解析的既有错误口径报错，不静默退化。
- **EXPECT-06 各入口同一事实源构造实参**：上述实参形态在所有构造点一致——合回前验证与合回后复验（同步 / 异步两体）、分析红灯核验、看板单跑与整文件运行、全量失败显式重跑（现内联拼「目标.方法」的构造点收编进同一构造）、任务设置模板 `testOne`；不允许出现第二套拼接。确认复验（按目标整组）与定时重跑（按方法名）不属「目标.方法」构造点，行为不变（核查依据见 design.md 调用链一节）。【边界】同一批登记方法逐方法一条实参一条命令的既有口径不变（BUG-20261215-015 EXPECT-04）。

## 界面展示

不涉及界面改动：本单只修正 Swift 过滤实参的构造逻辑与命令账本里的实参形态，看板页面、任务卡与回执文案无新增或调整（合回验证失败的既有展示直接受益，无需改版）。

## 验收标准

- [ ] 新登记红灯用例由红转绿：`node --test scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`（EXPECT-01 / 02 / 04 / 06 的 SC-01～05）与 `node --test scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs`（EXPECT-06 的 SC-06）；`npm run lint` 0 错误 0 警告。
- [ ] 受影响的既有用例随本单修订后转绿（清单与修订原因见 test-cases.md「用例影响」）：`node --test scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs`、`scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs`、`scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs`、`node --test scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs`、`node --test scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs`；核查后不受影响的 `swift-stack-req-20261215-002.test.mjs`、`swift-confirm-reverify-req-20261216-012.test.mjs` 等保持通过。
- [ ] 真实包复验（人工，合回前）：在 litenvi-swift 仓库对 `LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion` 实参执行 `swift test --filter`，确认输出出现该方法的 ✔ 执行记录、不再出现 No matching test cases were run；受影响工作区 `litenvi-swift-worktrees/BUG-20261221-001` 复工后合回前验证通过、不再 merge-failed。
- [ ] 回归保障：全量 `npm test` 通过——既有护栏（顶层用例实参形态、零匹配拦截、V1/V2 路由、目标名推导）不回退。
