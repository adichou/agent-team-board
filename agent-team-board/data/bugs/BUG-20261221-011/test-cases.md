# 用例 — BUG-20261221-011 修复 ATB 收口复验漏选 Swift Testing suite 内用例

## 用例统计

- 总数：6 例，全部为本单新行为的红灯用例（修复实现开始前有效断言红灯；引用解析、lint 与红灯由 `refine done` 核验，红灯点见下方「当前结果」）。护栏行为（EXPECT-03 顶层用例现行形态、EXPECT-05 退化口径与零匹配拦截）不另立用例，豁免理由见对应分组。
- 按预期行为分布（EXPECT 编号见条目 README「期望行为」）：
  - EXPECT-01（suite 内用例实参带 suite 链）：SC-01（分析红灯核验入口）、SC-02（合回前验证 + 合回后复验入口），共 2 例。
  - EXPECT-02（嵌套 suite 实参带完整类型链）：SC-03，共 1 例。
  - EXPECT-03（顶层用例保持「目标.方法」）：豁免专用用例——该形态是 REQ-20261215-002 / BUG-20261215-015 已验收的现行行为，属护栏不登记；修复实现后由既有用例 `swift-filter-bug-20261215-015`（修订后）与 `swift-stack-req-20261215-002` 继续守护。
  - EXPECT-04（XCTestCase 类方法同规则）：SC-04，共 1 例。
  - EXPECT-05（退化口径与零匹配拦截不变）：豁免专用用例——退化与拦截均为现行护栏行为，本单不改其口径；由既有用例 `swift-mode-routing-req-20261216-012`（V1/V2 路由与诊断）、`swift-confirm-reverify-req-20261216-012`（按目标整组过滤）与 BUG-20261215-015 系用例继续守护。
  - EXPECT-06（各入口同一事实源构造）：SC-05（全量失败显式重跑入口，batch 内联拼装点收编）、SC-06（看板测试用例卡单跑入口），共 2 例；SC-01 / SC-02 同时守护分析核验与合回验证两个入口的统一性。
- 测试文件与方法（分区依据：bin/tasks 经模拟 Agent 驱动真实 atb.mjs 的 CLI 入口；ui/requirements 经真实页面与生产前后端驱动）：
  - `scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`（helper 链 `i_createMockAgent → lite-child_process / lite-cmd-git / lite-process`，swift 在外部命令边界承接、账本 argv 作实参形态观测面）
    - SC-01 → `testRefineFilterUsesSuiteChain`
    - SC-02 → `testMergebackFilterUsesSuiteChain`
    - SC-03 → `testMergebackFilterUsesNestedChain`
    - SC-04 → `testMergebackFilterUsesXCTestChain`
    - SC-05 → `testBatchRerunUsesSuiteChain`
  - `scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs`（helper 链 `i_openBoard → i_openItem → /api/testing/case-run 真实路由`）
    - SC-06 → `testCaseRunUsesSuiteChain`
- 实参形态事实依据（本机 Apple Swift 6.4.4 / swift-tools-version 6.0，最小探针包逐项实测，2026-12-21）：

  | 声明形态 | 真实测试 ID（swift test list） | 实参「目标.方法」（现行） | 实参「目标.类型链/方法」（本单要求） |
  | --- | --- | --- | --- |
  | 目标内顶层 `@Test func` | `Target.method()` | 命中 | —（顶层无链，保持现行） |
  | `@Suite` struct 内 | `Target.Suite/method()` | 零匹配（退出码 0） | 命中 |
  | 嵌套 `@Suite` | `Target.Outer/Inner/method()` | 零匹配 | 命中 |
  | extension AppSuite 内 | `Target.AppSuite/method()` | 零匹配 | 命中 |
  | XCTestCase 类内 | `Target.Class/method` | 零匹配 | 命中 |

  零匹配形态一律输出 `warning: No matching test cases were run` 且退出码 0；全点号形态 `Target.Suite.method` 对 Swift Testing suite 命中、对 XCTestCase 不命中，因此统一规则取「点号接目标、斜杠接类型链与方法」这一种写法；`@Suite("显示名")` 的显示名不进 ID；`目标/方法`（斜杠）对顶层 ID 不命中。

- 当前结果（分析阶段，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-011`，2026-12-21）：6 例现红（全部为真实断言失败 ERR_ASSERTION，无装配问题、无等待超时；基线断言——refine done 成功、合回成功、卡片渲染、运行完成——均先通过，证明红在实参形态而非夹具），修复实现后应转绿：
- 开发阶段转绿留痕（2026-12-21，同工作区）：实现带链实参构造后 6 例全部转绿（两文件复跑 5+1 例全过，退出码 0）；SC-06 界面用例稳定性复核——单跑循环 10 次全过、与相邻同族文件 case-run-swift-bug-20261215-018 并行一轮 7 例全过；受影响既有用例 4 文件全绿；核查不受影响用例全部通过；`npm run lint` 0 错误 0 警告。例外：`swift-manifest-bug-20261215-017` 护栏用例「单行声明含嵌套 product 时仍取声明名」属认领时刻已有的已确认用例，其旧形态等值断言与带链实现冲突，开发阶段的修订被上报用例保护拦下、已恢复认领时版本并交回分析阶段修订（恢复后该文件 1 例红，即此待修订点）。
- 交回分析轮修订留痕（2026-12-21，refine-20，同工作区）：按「用例影响」既定方向修订该护栏断言——等值断言改为带链形态 `AlphaTests.ATBLintestNoLitenviCleanupInTestTests/tupleInjectionRequiresRevocation`（样例方法声明在 struct `ATBLintestNoLitenviCleanupInTestTests` 内，实参按包裹类型链构造；仍为精确相等，判别力不变，不改弱断言）。修订后复跑核验：该护栏文件 4 例全绿；本单 6 例与受影响既有用例共 7 文件 29 例全过；核查不受影响文件（`swift-stack-req-20261215-002`、`swift-confirm-reverify-req-20261216-012`）11 例全过；`npm run lint` 0 错误 0 警告。明细见 design.md「实施记录」。
  - SC-01 红灯点：「过滤实参应为带 suite 链的 LiteUITests.LiteAppTests/testLaunch…」实得 `["LiteUITests.testLaunch…"]`（现行「目标.方法」零匹配形态）；此前 `refine done` 核验成功（红灯响应被有效消费）基线通过。
  - SC-02 红灯点：「两阶段过滤实参均应为 LiteUITests.LiteAppTests/testLaunch…」实得两条 `["LiteUITests.testLaunch…"]`；合回前验证与合回后复验均通过、条目合回 1 条的基线通过——零匹配拦截在假 swift 响应下放行，红仅在实参形态断言。
  - SC-03 红灯点：「嵌套 suite 过滤实参应为 LiteUITests.LiteAppTests/EndpointSuite/testHubKeepsOrder」实得 `["LiteUITests.testHubKeepsOrder", …]`。
  - SC-04 红灯点：「XCTestCase 过滤实参应为 LiteUITests.LiteAppXCTests/testLaunchRecordsEmpty」实得 `["LiteUITests.testLaunchRecordsEmpty", …]`。
  - SC-05 红灯点：「重跑过滤实参应为带 suite 链形态」实得 `["DemoTests.testSave","DemoTests.testDelete"]`；首轮全量按真实失败留痕 failed、重跑转通过留痕 passed 的基线通过（重跑命令在假 swift 下能通过，但实参形态对不上真实 ID——真实包上即 BUG 现场的零匹配）。
  - SC-06 红灯点：「suite 内用例单跑应按带链实参通过」实得 `passed:false`，命令原文 `swift test --filter ATBSwiftLintTests.testSave`（现行形态查不到按带链实参装配的响应表）；卡片渲染、「运行」按钮可点、接口 200 的基线通过。
- 执行与 lint 命令：
  - `node --test scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`（当前 5 例全红）
  - `node --test scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs`（当前 1 例红）
  - `npm run lint`（0 错误 0 警告）
- 用例影响（按被改入口反查，逐条核查表见条目 design.md「用例影响与既有用例反查」；修订动作已全部落地——4 文件随开发阶段实现落地，`swift-manifest-bug-20261215-017` 的护栏等值断言经交回分析轮按同一方向修订落地，2026-12-21）：
  - 受影响须修订：`scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs`（SC-01～04 的 includes 与「无斜杠字面量」正则断言）、`swift-manifest-bug-20261215-017.test.mjs`（实参精确相等断言）、`swift-mode-routing-req-20261216-012.test.mjs`（SC-02 实参 includes、SC-04 重跑实参断言）、`scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs`（SC-01～04 实参 argv / 命令文本 / 响应表按键）、`swift-run-coverage-req-20261216-012.test.mjs`（范围实参与响应表按键）。修订方向：样例方法都在 `struct` 内，实参改为「目标.suite/方法」带链形态；各单的判定类断言（零匹配、部分失败、模式路由）不变。
  - 核查后不受影响（实现后复跑确认）：`swift-stack-req-20261215-002.test.mjs`（断言宽松：发起过 --filter、实参 includes('AlphaTests')，带链后仍满足）、`swift-confirm-reverify-req-20261216-012.test.mjs`（确认复验按目标整组过滤，实参不含方法名）、`swift-scheduled-run-req-20261216-012.test.mjs`、`swift-review-coverage-bug-20261215-019.test.mjs`、`swift-release-maintest-req-20261216-012.test.mjs`（覆盖率 / 发布前验证不构造逐方法过滤实参）。

## 具体用例

### EXPECT-01 suite 内用例的过滤实参带 suite 链

对应 README 预期行为：登记方法声明在 `@Suite` 类型内时，`swift test --filter` 实参为 `目标.类型名/方法`（点号接目标、斜杠接类型链与方法，不带括号、不锚定、不转义正则元字符），实测命中真实 ID `目标.类型名/方法()`；类型链取类型名而非 `@Suite` 显示名。

#### 正常流程

##### SC-01 分析核验对 suite 内用例生成带链过滤实参

- 前置数据：litenvi-swift 真实形态的内存 SwiftPM 包（Package.swift 声明测试目标 LiteUITests、path Tests/Library/LiteUITests），登记文件 `@Suite("样例套件显示名", .serialized) struct LiteAppTests` 内含登记方法；条目用例文档以 code-ref-swift 登记该引用（复刻 litenvi-swift BUG-20261221-001 卡死现场）。
- 真实入口操作：模拟 Agent 领取分析（`refine next`）→ 写条目文档 → `refine done` 触发 Swift 红灯核验。
- 明确预期：`refine done` 成功（红灯响应为有效红灯输入）且 swift 账本中过滤实参恰为 `LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion` 一条。
- 独立观测：swift 命令替身的调用账本 argv（ATB 真实构造的实参原文），不读内部函数返回值反推。
- 环境边界：V1 模式（仅声明 litenvi-swift 依赖）；swift 在外部命令边界装配红灯输出（✘ 执行记录 + 退出码 1），命令构造、输出解析与核验判定均为 ATB 真实实现。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · `testRefineFilterUsesSuiteChain`

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs",
  "method": "testRefineFilterUsesSuiteChain"
}
```

##### SC-02 合回验证对 suite 内用例生成带链过滤实参

- 前置数据：同形态包与登记；开发子代理领取（`loop next → claim`）→ 写文档 → `report` → `run receipt`（触发合回前验证）→ `loop mergeback`（触发合回后复验）。
- 真实入口操作：完整上报与合回流程由模拟 Agent 经宿主终端工具执行。
- 明确预期：合回成功（合回前后验证在假 swift 下均通过）且两阶段的过滤实参均为 `LiteUITests.LiteAppTests/testLaunch…`（逐方法一条实参一条命令）。
- 独立观测：swift 账本 argv；合回结果以 mergeback JSON 的 merged/failed 计数印证。
- 环境边界：V1 模式；swift 装配为通过响应（✔ 执行记录含登记方法名 + 退出码 0，零匹配判定放行）；零匹配拦截口径本身不属本单断言（护栏，EXPECT-05）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · `testMergebackFilterUsesSuiteChain`

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs",
  "method": "testMergebackFilterUsesSuiteChain"
}
```

#### 异常流程

零匹配判失败由既有护栏承接（README EXPECT-05 豁免）：本次实测确认零匹配形态退出码 0（`swift test --filter` 对 suite 用例无匹配时输出 warning 且以成功码结束），ATB 零匹配拦截（REQ-20261215-002 SPEC-02-3）据此判失败——拦截口径不变，修复后实参可命中即不再触发。

### EXPECT-02 嵌套 suite 用例实参带完整类型链

对应 README 预期行为：方法声明在嵌套类型内时实参为 `目标.外层/内层/方法`，最外层类型与目标点号连接、其余层级与方法名斜杠连接。

#### 正常流程

##### SC-03 嵌套 suite 用例实参带完整类型链

- 前置数据：同形态包；登记文件声明 `struct LiteAppTests { struct EndpointSuite { @Test func testHubKeepsOrder() } }` 并登记该方法。
- 真实入口操作：完整上报与合回流程（同 SC-02 入口）。
- 明确预期：两阶段过滤实参均为 `LiteUITests.LiteAppTests/EndpointSuite/testHubKeepsOrder`。
- 独立观测：swift 账本 argv。
- 环境边界：V1 模式；swift 装配为通过响应。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · `testMergebackFilterUsesNestedChain`

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs",
  "method": "testMergebackFilterUsesNestedChain"
}
```

### EXPECT-03 目标内顶层用例保持现行形态（护栏）

豁免专用用例：顶层用例的「目标.方法」实参是 REQ-20261215-002 / BUG-20261215-015 已验收的现行行为，本单不得改变；由修订后的 `swift-filter-bug-20261215-015` 与宽松断言的 `swift-stack-req-20261215-002` 继续守护，不另立用例。

### EXPECT-04 XCTestCase 类方法同规则覆盖

对应 README 预期行为：XCTestCase 子类内方法按同一包裹类型链规则构造实参 `目标.类名/方法`（真实 ID 无括号；全点号形态实测不命中，统一规则必须点号接目标、斜杠接类型链与方法）。

#### 正常流程

##### SC-04 XCTestCase 类方法实参同规则覆盖

- 前置数据：同形态包；登记文件声明 `final class LiteAppXCTests: XCTestCase { func testLaunchRecordsEmpty() }` 并登记该方法（test 前缀方法按既有登记识别口径计入，无需 @Test 属性）。
- 真实入口操作：完整上报与合回流程（同 SC-02 入口）。
- 明确预期：两阶段过滤实参均为 `LiteUITests.LiteAppXCTests/testLaunchRecordsEmpty`。
- 独立观测：swift 账本 argv。
- 环境边界：V1 模式；swift 装配为通过响应；样例内容不真实编译（XCTest 方法体为占位断言）。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · `testMergebackFilterUsesXCTestChain`

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs",
  "method": "testMergebackFilterUsesXCTestChain"
}
```

### EXPECT-05 推导退化与零匹配拦截口径不变（护栏）

豁免专用用例：退化口径（无链按「目标.方法」、无目标按仅方法名）与零匹配拦截（退出码 0 但无执行记录判失败）均为现行护栏行为，本单不改其口径；由 `swift-mode-routing-req-20261216-012`（模式路由与插件诊断）、BUG-20261215-015 系用例（退化与逐方法一条命令）继续守护，不另立用例。

### EXPECT-06 各入口同一事实源构造实参

对应 README 预期行为：合回前 / 合回后复验、分析核验、看板单跑、整文件运行、全量失败重跑等全部构造点生成一致的带链实参，不允许第二套拼接（batch 现内联拼「目标.方法」的构造点收编统一构造）。

#### 正常流程

##### SC-05 全量失败重跑实参带 suite 链

- 前置数据：V2 形态包（litenvi-swift 依赖 + atb-lintest 插件两要素齐备）；`Tests/DemoTests/DemoSuite.swift` 内 `struct DemoSuite` 带登记方法 testSave / testDelete 并双引用登记。
- 真实入口操作：完整上报与合回（首轮全量失败留痕 failed）→ `loop fulltest --rerun` 显式重跑。
- 明确预期：重跑对两个失败方法各发起一条范围命令，过滤实参恰为 `DemoTests.DemoSuite/testSave` 与 `DemoTests.DemoSuite/testDelete`；重跑转通过按真实结果留痕 passed。
- 独立观测：仅统计重跑阶段发起的 swift 调用账本（快照合回后账本长度作分界），合回前验证 / 合回后复验的范围调用不混入。
- 环境边界：V2 插件范围入口（`swift package --disable-sandbox atb-lintest --filter`）；atb-lintest 槽按调用序装配「全量前两轮失败、范围调用回显通过」，与 REQ-20261216-012 既有重跑夹具同形态。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · `testBatchRerunUsesSuiteChain`

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs",
  "method": "testBatchRerunUsesSuiteChain"
}
```

##### SC-06 看板单跑 suite 用例按带链实参真实运行

- 前置数据：真实看板首页装配（ui 分区入口）；内存卷播种 SwiftPM 包（Package.swift 声明目标 ATBSwiftLintTests、path Tests）与 `Tests/ExampleTests.swift`（`@Suite struct ExampleTests` 内 `@Test func testSave`）；条目带一张 code-ref-swift 卡。
- 真实入口操作：打开条目「测试用例」页签，点 Swift 卡「运行」按钮（页面按钮驱动 `/api/testing/case-run` 真实路由）。
- 明确预期：单跑判通过且 swift 账本恰一次调用，argv 为 `test --filter ATBSwiftLintTests.ExampleTests/testSave`，cwd 为项目根；卡片显示绿勾、按钮恢复。
- 独立观测：页面等待同请求响应体（passed）与 swift 命令替身账本 argv 两个互相独立的观测面；响应表按带链实参装配——修复前现行实参查不到表、零匹配判不通过，红在预期断言而非夹具。
- 环境边界：swift 在外部命令边界按实参查表回输出与退出码；卡片源码切片渲染、按钮装配为既有行为基线。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs` · `testCaseRunUsesSuiteChain`

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs",
  "method": "testCaseRunUsesSuiteChain"
}
```

## 场景登记

对象「登记的 Swift 用例（按方法声明形态分）」的通道与关键场景逐条闭合（编号本条目内唯一）：

- SCEN-01 suite 内登记用例走收口复验（合回前验证 / 合回后复验）。（对应：EXPECT-01 SC-02）
- SCEN-02 suite 内登记用例走分析红灯核验（refine done）。（对应：EXPECT-01 SC-01）
- SCEN-03 嵌套类型内的登记用例。（对应：EXPECT-02 SC-03）
- SCEN-04 XCTestCase 类内的登记用例。（对应：EXPECT-04 SC-04）
- SCEN-05 suite 用例全量失败后的显式重跑。（对应：EXPECT-06 SC-05）
- SCEN-06 看板测试用例卡单跑 suite 用例。（对应：EXPECT-06 SC-06）
- SCEN-07 目标内顶层登记用例（现行形态回归保障）。（处置：UC-01）
- SCEN-08 目标推导不出 / 链推导不出的退化登记。（处置：UC-02）

## 未覆盖范围

- **UC-01 SCEN-07 顶层用例形态**：现行「目标.方法」实参实测命中顶层真实 ID，是既有已验收行为；修复不得回退该形态（README EXPECT-03 护栏），由修订后的 BUG-20261215-015 系用例守护。（结论：不另立用例。）
- **UC-02 SCEN-08 退化口径**：无类型链 / 无目标的退化实参（「目标.方法」/ 仅方法名）为既有口径（BUG-20261215-015 EXPECT-04），零匹配拦截不变（README EXPECT-05 护栏）。（结论：不另立用例，既有用例承接。）
- **UC-03 泛型 suite（`struct Suite<T>`）与 `@Test` 参数化用例的 ID 变体形态**：探针未覆盖，构造规则对「声明的类型名」原样取用；真实项目遇到时按 `swift test list` 实测补正。（结论：本单不处理，记录边界。）
- **UC-04 真实 SwiftPM 工具链的最终命中**：仓库内用例经 swift 命令边界承接（账本观测实参形态）；「实参在真实工具链命中」在 litenvi-swift 受影响工作区按 README 验收标准第 3 条人工复验（与 BUG-20261215-015 验收口径一致）。（结论：人工核对项，不进登记用例。）
- **UC-05 确认复验与定时重跑通路**：确认复验按目标整组过滤（子串命中）、定时重跑按方法名过滤（子串命中）——均不受零匹配影响（探针实测），行为不变（design.md 调用链核查结论）。（结论：不处理。）
