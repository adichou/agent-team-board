# 测试用例 — BUG-20261215-020

## 用例统计

- **总数：2 条本单红灯用例**（真实页面 + 真实前后端，Playwright 驱动；环境边界用 litenvi 卷与内存 Git 承载），文件为 `scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`。
- **2026-12-16 分析续跑修订（开发交回）**：SC-02 夹具缺陷修订——原夹具种子未写 `Package.swift`，不满足本例自身前置「同 EXPECT-01（SwiftPM 项目）」，按已确认判定口径（项目根有 `Package.swift` 即 SwiftPM 项目；EXPECT-03 第 3 条无 `Package.swift` 维持现有分类不变）该夹具下 `Tests/` 分类不得生效，登记断言永远红灯且与 EXPECT-03 第 3 条矛盾。修订：夹具补一行 `Package.swift` 种子（同 SC-01 的 `f_PACKAGE_SWIFT_BEFORE`），不改动断言与预期；两例引用块为上一轮已登记原文，本轮未变。修订后实测（工作区含开发已完成的实现）两例全部转绿。
- **2026-12-16 分析修订（第二次开发交回，档位导航随 dev 演进过时）**：dev 最新合入 REQ-20261215-003 终版后「待测试」档（confirming）取消，`f_review` 的 `i_lane(f, 'confirming')` 点不到已不存在的筛选 chip，导航 30 秒超时——用例登记时（当日分析轮）该档位尚存在，属 dev 演进后用例过时，非实现缺口。修订：`f_review` 档位导航 `confirming` → `developing`（新模型下 in-progress 含已上报未合入一律归「开发中」档，与同族用例 case-count-consistency / commit-hash-facade 同一口径），夹具与全部断言逐字未动，文件头注释同步改写为当前事实；两例引用块仍为领取时已登记原文。修订后实测：两例 2/2 通过；文件 ESLint 0 错 0 警；全量 `npm run lint` 通过；护栏 per-commit-req-20261201-002 + config-classify-req-20261213-005 共 6/6 通过。
- **2026-12-15 实测（本条目工作区，dev 现状即缺陷现状）**：
  - `node --test scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`：2 例全部红灯，均落在本单分类断言上（`failureType: testCodeFailure`，ERR_ASSERTION 类）——SC-01 实际「汇总配置清单应包含 Package.swift，实际：[]」；SC-02 实际「汇总测试清单应包含用例文件，实际：[]」。夹具提交、报告生成管线、落盘读取全部正常执行，红灯来自 Swift 变更未进任何检视分类这一未实现行为本身。修复后应全部转绿。
  - `npx eslint scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`：0 错误 0 警告。
- 按预期行为分组：
  - **EXPECT-01 Swift 变更纳入检视分类，关键代码变更块有数据**：SC-01（1 例，覆盖配置 / 测试 / 公开接口三类与汇总、逐笔、落盘、摘要行四个观测面）。
  - **EXPECT-02 Swift 测试用例级净增减随测试分类展示**：SC-02（1 例，覆盖用例级明细与行级兜底两种形态）。
- 未覆盖范围（如实说明）：
  - **非 SwiftPM 项目行为不变（EXPECT-03 第 3 条）**：护栏由既有 Node 形态检视用例承担（见下方用例影响反查），不另设例。
  - **摘要区「测试用例变更」行计数**：单笔提交触达测试文件时按既有免检口径显示「OK」，行文字不随本单行为变化，故不做计数断言；测试分类的数据由 SC-01 / SC-02 的数据载荷与落盘断言决定性覆盖。
  - **覆盖率报告对 Swift 项目的运行支持、开发基线 `i_isTestFilePath` 对 Swift 测试目录的识别**：与本单检视分类不同源的缺口（见 design.md 调用链核查），另行登记，不在本单设例。
- **用例影响（既有用例反查，无受影响用例，不修订任何既有用例）**：改动入口 = `i_runDevChanges`（`scripts/lib/case-dev-changes.mjs`）的分类判定。按被改入口反查全部触达检视报告的既有测试文件，逐个核查夹具形态：

| 测试文件 | 触达方式 | 夹具形态 | 是否受影响及核查依据 |
| --- | --- | --- | --- |
| `scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` | 「代码检视」生成 + 报告断言 | Node 形态（package.json / index.mjs / scripts/tests/） | 不受影响——项目根无 Package.swift，按 README EXPECT-03 第 3 条走原分类路径 |
| `scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` | 同上 | Node 形态（package.json 种子 + JSON/YAML/TOML 配置） | 不受影响，依据同上 |
| `scripts/tests/ui/requirements/item-report.test.mjs`、`test-changes-bug-20261124-001.test.mjs`、`tests-row-timeline-bug-20261201-005.test.mjs`、`dev-changes-copy-icon-bug-20261203-002.test.mjs`、`dev-changes-tips-bug-20261202-005.test.mjs`、`report-summary-case-count-bug-20261203-009.test.mjs`、`drawer-summary-scroll-bug-20261205-003.test.mjs`、`requirements-detail.test.mjs`、`case-count-consistency-bug-20261126-001.test.mjs`、`commit-filter-direction-bug-20261202-032.test.mjs` | 摘要区 / 检视报告展示与断言 | 均为 Node 形态夹具 | 不受影响，依据同上 |

### 开发阶段核验记录（dev-23，2026-12-16，未修订任何登记用例）

- `npm run lint`：通过（0 错误 0 警告）。
- **SC-01**：实现完成后**已转绿**（`node --test scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`，1 通过 0 失败于该例）。
- 护栏（per-commit-req-20261201-002、config-classify-req-20261213-005 两文件）：6 例全部通过。
- **SC-02 无法随实现转绿——登记用例夹具缺陷，已交回分析修订**：`testSwiftTestCaseLevelChanges` 的夹具种子只写 `Tests/CheckTests/` 两个文件、未写 `Package.swift`，不满足本例前置条件「同 EXPECT-01」（SwiftPM 项目，项目根有 `Package.swift`）。按已确认判定口径（README 预期行为；EXPECT-03 第 3 条：项目根无 `Package.swift` 维持现有分类完全不变），该夹具环境下 `Tests/` 分类不得生效，`payload.tests` 为空是符合规格的正确行为，登记断言在此夹具下永远红灯，与 EXPECT-03 第 3 条矛盾。夹具补一行 `Package.swift` 种子（同 SC-01 的 `f_PACKAGE_SWIFT_BEFORE`）即满足前置条件；按「不得删改已确认用例」铁律开发不代改，详见 design.md「实施记录 → 交回分析」。实现已按方案完成并保留在工作区，夹具修订后两例应直接转绿。

### 复核收口记录（dev-28，2026-12-16，未改源码与用例）

- `npm run lint`：通过（0 错误 0 警告）。
- 本单用例（`node --test scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`）：SC-01 / SC-02 共 2 例全部通过。
- 护栏（per-commit-req-20261201-002 + config-classify-req-20261213-005）：6 例全部通过。
- 稳定性复核：本单用例单跑 5 次全部通过；与两份护栏同族文件并行跑 8/8 通过。

### 复工终验记录（dev-r1，2026-12-16，未改源码与用例）

- 人工退回已计划后再次认领，复用原停放工作区（分支含 dev 全部提交），实现与夹具均未改动。
- `npm run lint`：通过（0 错误 0 警告）。
- 本单用例：SC-01 / SC-02 共 2 例全部通过。
- 护栏（per-commit-req-20261201-002 + config-classify-req-20261213-005）：6 例全部通过。

### 冲突解决终验记录（dev-main，2026-12-16，实现语义与登记用例未改）

- 上一轮收口遗留的 dev 合并冲突（case-dev-changes.mjs 聚合与逐笔 2 处：dev 的 REQ-20261215-005 产品文档分类与本单 Swift 分类同区）按两边都保留解决，本单实现语义与 dev-23 一致，未删改任何登记用例；被合并滞留挡住的 item-report / per-commit / req-detail 三个测试文件取 dev 最新版本（用例保护按「差异来自同步目标分支」通过）。
- 旧档位模型（同步 dev 前的 08479e24c）下验证全绿：`npm run lint` 0 错 0 警；本单用例 2/2（单跑 3 轮稳定）；护栏（per-commit + config-classify + dev 同族 product-docs）10/10、同族并行 12/12。
- **同步 dev 最新后本单两例红灯，已交回分析修订**：`i_lane(f, 'confirming')` 的「待测试」泳道被 dev 最新移除（REQ-20261215-003 终版 46ac09064，已上报条目归「开发中」档），chip 不存在致导航 30 秒超时——用例登记时该泳道尚存在，属 dev 演进后用例过时，非实现缺口。请分析修订 `f_review` 档位（confirming → developing），夹具无需改（in-progress + agentCompletedAt 新模型下归 developing 档）；修订后两例应直接转绿。同因 REQ-20261215-005 的 product-docs 用例 4 例在 dev 最新失败，已另登记 BUG。

### 分析修订记录（refine-14，2026-12-16，档位导航修订）

- 按 dev-main 交回诉求修订 `f_review`：档位导航 `i_lane(f, 'confirming')` → `i_lane(f, 'developing')`（REQ-20261215-003 终版取消「待测试」档，`f_laneOf` 对 in-progress 一律归「开发中」；与同族用例同口径），并同步改写文件头注释；夹具与全部断言逐字未动，两例引用块保持领取时已登记原文。
- 修订后实测（条目工作区，含开发轮已完成的实现现场）：本单两例 2/2 通过（单跑 2 轮均通过）；`npx eslint` 该文件 0 错误 0 警告；全量 `npm run lint` 通过（退出码 0）；护栏 per-commit-req-20261201-002 + config-classify-req-20261213-005 共 6/6 通过（非 SwiftPM 项目行为不变）。
- 本轮无新登记红灯用例：两例均属领取时已有的登记（原文逐字一致），按核验合同不重复要求红灯；修订性质是用例随 dev 演进的导航适配，不是新行为。

## 具体用例

### EXPECT-01 Swift 变更纳入检视分类，关键代码变更块有数据

前置条件：SwiftPM 项目（项目根有 `Package.swift`）存在含条目单号的提交，提交触达 SwiftPM 清单、Swift 源码或 Swift 测试。操作与预期：`Package.swift` 与 `Package.resolved` 归入「配置变更」（汇总与逐笔清单含路径与行级差异，落盘小节与摘要行可见）；`Tests/` 下 `.swift` 归入「测试用例变更」；`Sources/` 下 `.swift` 按 public 声明面净变化归入「公开接口变更」（新增/删除/修改的 public 声明名进接口明细）。验收条件：一笔同时触达四类文件的提交生成报告后，`dev-changes.md` 三个小节分别含对应文件路径与行级差异，界面载荷汇总与逐笔一致，摘要区分类行显示对应计数，生成与留痕提交不抛错。

#### 正常流程

##### SC-01 Swift 清单、源码与测试变更进三类检视分类

- 对应预期行为：EXPECT-01（三类映射 + 四个观测面，详见上方规格文字）。
- 前置数据：内存仓库种子为 SwiftPM 项目初版（`Package.swift`、`Package.resolved`、`Sources/Check/Check.swift` 含 public struct 与 public func run、`Tests/CheckTests/CheckTests.swift` 含 @Test 用例）；一笔含条目单号提交同时更新四个文件（清单加依赖、依赖锁加 pin、源码加 public func validate、测试加 testValidate 用例）。
- 真实入口操作：条目详情「基本信息」点「代码检视」，等生成结束（按钮恢复可用）后读摘要区分类行、落盘 `dev-changes.md` 与 `dev-changes-json` 数据载荷。
- 明确预期与独立观测：
  1. 汇总清单：`payload.config` 含 `Package.swift`；`payload.tests` 含 `Tests/CheckTests/CheckTests.swift`；`payload.api` 含 `Sources/Check/Check.swift` 且 `added` 含 `validate`；
  2. 逐笔清单：该笔提交的 `timeline` 条目 config / tests / api 三个数组分别含对应文件；
  3. 落盘报告：「配置变更」「测试用例变更」「公开接口变更」三个小节分别含对应路径，接口小节含新增 public 名 `validate`；
  4. 摘要行：配置行计数「修改 2」（清单 + 依赖锁）、接口行计数「修改 1」（源码文件）；测试行受单笔免检显示 OK，不做计数断言。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs` / `testSwiftChangesEnterReviewCategories`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs","method":"testSwiftChangesEnterReviewCategories"}
```

- 当前结果：已转绿（2026-12-16 开发实测实现后转绿；同日 refine-14 档位导航修订后在 dev 最新模型下复测仍通过，本例三类分类与四个观测面全部通过）。

### EXPECT-02 Swift 测试用例级净增减随测试分类展示

前置条件：同 EXPECT-01，提交触达 `Tests/` 目录下的 `.swift` 测试文件。操作与预期：Swift 测试用例（`test` 前缀方法或紧邻上一非空行以 `@Test` 开头的声明，与登记检查 `i_swiftTestMethods` 同一口径）的净新增 / 净删除进入该文件用例明细（界面载荷 `tests[].added` / `tests[].removed`）；触达但无可识别用例变化的文件仍进分类并展示行级差异，不静默丢弃。验收条件：一笔提交新增一个用例方法并修改另一个无用例变化的 Swift 测试文件后，载荷 `tests` 含两文件；前者用例明细含新增用例名且无删除，后者行级差异含实际变更行且不虚报用例。

#### 异常流程

##### SC-02 Swift 测试用例级净增减与行级兜底

- 对应预期行为：EXPECT-02（用例级净增减 + 无用例变化文件的行级兜底）。
- 前置数据：内存仓库种子为 SwiftPM 项目（项目根有 `Package.swift`，满足本例前置「同 EXPECT-01」）且已有 `Tests/CheckTests/CheckTests.swift`（含 @Test 用例 testRuns）与 `Tests/CheckTests/TestSupport.swift`（纯辅助常量，无 test 方法）；一笔含条目单号提交新增 testValidate 用例并修改 TestSupport 常量。
- 真实入口操作：同 SC-01，生成检视报告后读数据载荷与落盘报告。
- 明确预期与独立观测：
  1. 两个 Swift 测试文件都进 `payload.tests`；
  2. 用例文件明细 `added` 含 `testValidate`、`removed` 为空（既有用例未被删）；
  3. 辅助文件 `added` / `removed` 为空（不虚报用例）但 `lines.added` 含实际新增行 `    static let version = "2"`；
  4. 落盘「测试用例变更」小节含两个文件路径。
- 实际文件/方法：`scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs` / `testSwiftTestCaseLevelChanges`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs","method":"testSwiftTestCaseLevelChanges"}
```

- 当前结果：已转绿（2026-12-16 续跑修订夹具补种 `Package.swift` 后转绿；同日 refine-14 档位导航修订后在 dev 最新模型下复测仍通过。红灯原因「汇总测试清单为空数组」系夹具未满足自身 SwiftPM 前置所致，非实现缺口，实现已按 design.md 方案完成于工作区）。

### EXPECT-03 边界与既有行为保持

豁免专用用例：三条边界均是与当前实现一致的保持性边界，不是本单新行为——无 public 声明面净变化的 `Sources/` 变更不入接口分类只计概览数（修复实现时不得把所有 Swift 文件硬塞进分类）、Swift 文件内容异常按空声明面处理不阻塞生成、非 SwiftPM 项目走原分类路径；第 3 条的护栏由既有 Node 形态检视用例承担（见用例影响反查表），均无红灯可言，故豁免专用用例。

## 运行命令

- 本单用例（分析阶段红灯，修复后应转绿）：`node --test scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`
- 本单 lint：`npx eslint scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`（0 错误 0 警告）
- 开发收口另跑（不受影响的护栏，全绿口径）：`node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs`
