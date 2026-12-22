# BUG-20261222-013 测试用例

## 用例统计

- 总用例数：2（SC-01 / SC-02，均为本轮新登记的红灯用例，真实行为用例；无未实现占位。SC-03 复用 SC-02 的用例，统计只计一次）。当前红绿结果：修复前 2 例全部红灯（首个失败断言为 node:assert 断言失败），待开发修复后转绿。
- 预期行为与用例对应：
  - EXPECT-01 参数化用例的通过输出算已执行：SC-01（1 例）。
  - EXPECT-02 参数化用例的失败输出也算已执行：SC-02（1 例）。
  - EXPECT-03 部分用例失败不误放行：SC-03（复用 SC-02 用例）。
  - EXPECT-04 护栏不变：豁免专用用例（理由见该节）。
- 涉及的测试文件与方法：`scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs` 的 `testCloseoutConfirmsParameterizedPassOutput`、`testCloseoutConfirmsParameterizedFailedSummary`。两例均从真实入口驱动：mock agent 经宿主终端工具执行完整 atb（loop next → claim → report → receipt → loop mergeback），看板数据与项目文件落 lite 内存卷、Git 用真 Git，swift 在外部命令边界承接真实形态的 Swift Testing 输出与退出码，合回结论作执行确认口径的观测面。
- 用例影响与变更说明（新增登记，无既有用例改删）：
  - 本单按 `i_swiftRangeExecuted` 的全部调用点反查受影响面：`worktree-verification.mjs` 的 `f_swiftZeroMatch`（合回前验证 / 合回后复验，传入展示名）是唯一经展示名分支的调用点，也是两例红灯的验证入口；`case-run.mjs` `f_spawnSwiftFilter`、`batch.mjs` `f_rerunSwiftMethods`、`refine-verification.mjs` `f_checkSwiftRed`、`cron-tasks.mjs` `f_rerunSwiftFailures` 四处均不传展示名、按方法名自行匹配，不经本单修复点（该「纯展示名输出认不出」属 BUG-20261222-005 接线范围的另一缺口，建议单独登记，不在本单扩改，见 design.md 调用链核查）。
  - 既有护栏用例不受影响：`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` 的显示名放行 / 拒绝两例（`testMergebackRecognizesSwiftDisplayName` / `testMergebackRejectsOtherSwiftDisplayName`）走无 with N test cases 的原前缀形态，行为不变。
- 执行命令（文件级真实执行，工作区根运行）：
  - `node --test scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs`
  - 红灯核验同形态（refine done 实际使用）：`node --test --test-name-pattern '^(SC-01 合回验证确认参数化用例的通过输出|SC-02 合回验证以参数化汇总行为执行确认依据)$' scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs`
  - lint：`npm run lint`（本单关联文件已核对 0 错 0 警）。
- 未覆盖范围：
  - V2 模式（atb-lintest 插件）输出格式下展示名分支同样生效（分支在 V2 轮次汇总判定之前），但本单不验证插件输出格式，用例按 BUG 现场 V1 形态（`swift test --filter`）装配；插件输出格式如另有形态缺口应另行登记。
  - case-run / batch 重跑 / cron 重跑 / 分析红灯核验四条不经展示名分支的路径（见影响说明），本单不写用例也不修——属另一缺口。

## 场景登记

- SCEN-01 参数化用例全部 case 通过，swift 退出码 0、输出仅展示名汇总行：合回前验证 / 合回后复验确认已执行、条目合回（对应：EXPECT-01 SC-01）。
- SCEN-02 参数化用例失败形态（✘ with N test cases failed 汇总行）：已执行确认同样成立，「通过与否」由退出码表达、不报零匹配（对应：EXPECT-02 SC-02）。
- SCEN-03 参数化用例部分 case 失败：输出先出 Test case 单条行、再出汇总行，确认以汇总行为准（对应：EXPECT-03 SC-03）。
- SCEN-04 普通用例输出（无 with N test cases）、方法名确认、展示名不匹配、零匹配拦截：口径不变，为既有护栏（对应：EXPECT-04，豁免专用用例）。

## 具体用例

### EXPECT-01 参数化用例的通过输出算已执行

`✔ Test "展示名" with N test cases passed` 确认该登记方法已执行，不补记零匹配失败；判定仍要求展示名与登记方法源码里的 `@Test("…")` 字面一致。验收说明见 README 期望行为 EXPECT-01。

#### 正常流程

##### SC-01 合回验证确认参数化用例的通过输出

- 对应预期行为：EXPECT-01（场景登记 SCEN-01）。
- 前置数据：V1 模式 SwiftPM 项目（Package.swift 仅声明 litenvi-swift），`Tests/Library/LiteUITests/LiteAppTests.swift` 内 `extension LiteAppTests` 声明参数化方法 `@Test("文件导入按钮交付预设结果", arguments: […]) func testClickDeliversMockSelection(…)`，条目 test-cases.md 登记 code-ref-swift 引用。
- 真实入口操作：mock agent 执行 loop next → claim → report → receipt（触发合回前验证）→ loop mergeback（合回后复验）；swift 命令边界对 --filter 调用装配 BUG 现场输出 `✔ Test "文件导入按钮交付预设结果" with 3 test cases passed after 0.107 seconds.`（退出码 0，无方法名）。
- 预期：两阶段零匹配确认都以 with N test cases 汇总行确认已执行，不补记零匹配失败结论，条目合回（merge.merged = 1、failed = 0，结论不含「零匹配」）。
- 独立观测：loop mergeback 返回的合回结论（逐条 state 与 reason），不读内部判定函数。
- 修复前红灯：展示名前缀对不上 → 补记「零匹配：登记方法 … 未在输出中确认执行」→ 合回被拒（merged = 0）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs",
  "method": "testCloseoutConfirmsParameterizedPassOutput"
}
```

### EXPECT-02 参数化用例的失败输出也算已执行

`✘ Test "展示名" with N test cases failed` 同样确认已执行——「已执行」与「通过与否」分开，失败由命令退出码表达，不能因为认不出输出而报成零匹配。验收说明见 README 期望行为 EXPECT-02。

#### 正常流程

##### SC-02 合回验证以参数化汇总行为执行确认依据

- 对应预期行为：EXPECT-02（场景登记 SCEN-02）。
- 前置数据：同 SC-01（同一 SwiftPM 项目与登记引用）。
- 真实入口操作：同 SC-01 流程；swift 命令边界装配 `✘ Test case "…" recorded an issue` 单条行 ×2 + `✘ Test "文件导入按钮交付预设结果" with 3 test cases failed after 0.107 seconds.` 汇总行（部分 case 失败的真实输出形态）。退出码取 0 为构造配对：真实失败退出码非 0、由退出码判失败、不进入零匹配分支；退出码 0 是零匹配确认唯一可达的输入前提，用于在该入口隔离核验「已执行确认与通过与否解耦」的分支合同（输出行本身用真实形态，见 design.md 方案）。
- 预期：汇总行确认已执行（Test case 单条行不算整例确认、也不拦住汇总行确认），不补记零匹配失败结论，条目合回（merge.merged = 1、failed = 0）。
- 独立观测：同 SC-01，loop mergeback 合回结论。
- 修复前红灯：认不出汇总行形态 → 补记零匹配失败 → 合回被拒（merged = 0）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs",
  "method": "testCloseoutConfirmsParameterizedFailedSummary"
}
```

### EXPECT-03 部分用例失败不误放行

参数化用例里只有部分 case 失败时，Swift Testing 会先出 `✘ Test case … recorded an issue` 再出汇总行；确认执行以带 `Test "展示名"` 的汇总行为准，单条 `Test case` 行不算整例执行确认。验收说明见 README 期望行为 EXPECT-03。

#### 正常流程

##### SC-03 汇总行是确认依据、Test case 单条行不拦确认

- 对应预期行为：EXPECT-03（场景登记 SCEN-03）。复用 SC-02 用例（统计只计一次）：SC-02 的输入即「Test case 单条行 + 汇总行」的部分失败真实形态，断言验证「确认以汇总行为准」——汇总行在场即确认已执行、条目合回。
- 「只有 Test case 单条行、没有带 `Test "展示名"` 汇总行的输出仍判未确认」为护栏口径（零匹配拦截不放松）：该负面形态在真实 Swift Testing 行为下伴随非 0 退出码、不经零匹配分支，不单独立用例；由修复形态（整行前缀精确比对，`Test case` 行不满足任何前缀）与 EXPECT-04 护栏共同保障。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs",
  "method": "testCloseoutConfirmsParameterizedFailedSummary"
}
```

### EXPECT-04 护栏不变

无 `with N test cases` 的普通用例输出、只用方法名确认、零匹配拦截三条口径不变；展示名仍须与登记方法源码里的 `@Test("…")` 字面一致，不做模糊匹配。验收说明见 README 期望行为 EXPECT-04。

豁免专用用例：护栏口径为既有行为、不属本单新行为，既有护栏用例已覆盖——`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` 的 `testMergebackRecognizesSwiftDisplayName`（普通展示名放行）/ `testMergebackRejectsOtherSwiftDisplayName`（不匹配展示名仍零匹配拦截）与零匹配拦截既有用例（方法名不在输出仍判失败）在本单修复后行为应不变，开发修复后以全量回归核对。
