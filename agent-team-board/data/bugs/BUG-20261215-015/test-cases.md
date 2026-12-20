# 测试用例 — BUG-20261215-015

Swift 关联用例的 `swift test --filter` 装配（测试目标名推导 + 过滤表达式构造）在真实 SwiftPM 包上零匹配。本文登记本单 4 个新行为红灯用例，全部为新增；实现尚未修复，用例断言按 README 规格清单（EXPECT-01～04）编写，当前实现下必然以有效断言失败（ERR_ASSERTION）红灯，供开发轮跑绿。

## 用例统计

总数：4 例（全部为本轮新增红灯用例；README「期望行为」中的护栏预期不列入规格清单、不登记用例，见下方护栏说明）。

| 规格（EXPECT 编号） | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 测试目标名取自 Package.swift 声明的测试 target | SC-01 | 1 | swift-filter-bug-20261215-015.test.mjs / testRefineFilterUsesManifestTarget |
| EXPECT-02 任务设置 testing.swiftTargets 声明作为目标名来源 | SC-02 | 1 | 同上 / testRefineFilterUsesDeclaredSwiftTargets |
| EXPECT-03 过滤表达式按字面量构造、能在真实工具链命中 | SC-03 | 1 | 同上 / testRefineFilterCoversAllMethods（形态断言专项；同名方法覆盖同时关联 EXPECT-04，统计只计一次） |
| EXPECT-04 登记方法全部真实执行、同名方法不混淆 | SC-04 | 1 | 同上 / testMergebackFilterCoversAllMethods |

测试文件：`scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs`（bin 分区 tasks 目录，与 REQ-20261215-002 的 swift-stack 用例同一入口形态：模拟 Agent 经宿主终端工具完整执行 atb.mjs，swift 命令在边界承接、命令账本作过滤实参观测面）。

护栏说明（不登记用例）：Node 项目合回验证行为、Swift 零匹配检测与失败原因口径由既有用例守护——零匹配检测见 REQ-20261215-002 的 SC-07（`scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs`），Node 合回验证见 `scripts/tests/bin/loop/`、`scripts/tests/bin/tasks/` 既有合回用例；按登记合同护栏用例不登记、不写进条目用例。

### 用例影响（反查）

本单改动的入口是 `scripts/lib/swift-cases.mjs` 的 `i_swiftTestTargetOf`（目标名推导）与 `i_swiftFilterExpr`（过滤表达式构造）。按入口反查全部生产调用方与既有用例：

| 调用方 / 用例文件 | 是否受影响 | 核查依据与动作 |
| --- | --- | --- |
| `scripts/lib/refine-verification.mjs`（分析上报核验：`f_groupSwiftByTarget` + `i_swiftFilterExpr`） | 受影响（缺陷现场之一） | 本单红灯用例 SC-01～SC-03 直接覆盖该路径 |
| `scripts/lib/worktree-verification.mjs`（合回验证：`i_closeoutCases` + `i_runCloseoutChecks` 同步/异步两体） | 受影响（缺陷现场之一） | 本单红灯用例 SC-04 覆盖 report 合回前验证与 loop mergeback 合回后复验两阶段 |
| `scripts/lib/case-registration.mjs`（`i_isSwiftTestFilePath`，登记检查判定 Swift 测试文件） | 不受影响 | 本单不改测试文件位置判定；该函数不参与目标名与过滤表达式 |
| `scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs`（REQ-20261215-002 既有 9 例） | 修复后仍应通过 | SC-05 对 `--filter` 实参只断言「互不相同」与「包含目标名 AlphaTests/BetaTests」（430～452 行），修复后的 `目标.方法` 字面量形态仍满足；SC-01/SC-06/SC-07 断言执行与失败判定，不绑定表达式形态。本单不修改该文件；若开发实现使其实际失败，按用例修订流程交回分析 |
| 其余含「swift」字样的测试（`litenvi-self-project`、`litenvi-mode-requirement`、`req-detail-testcase`、`atb-dev` 配置守护等） | 不受影响 | 这些文件只涉及 litenvi 生效判定、提示词路由、`code-ref-swift` 页面渲染与设置页展示，不调用 swift 过滤推导 |

### 执行命令

- 本单关联用例：`node --test scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs`
- 静态检查：`npm run lint`（项目 eslint.config.mjs，`--max-warnings 0`）

### 当前红绿结果（分析轮实测）

- lint：0 错误 0 警告（`npm run lint` 退出码 0，未修改任何规则与忽略项）。
- 4 例全部红灯：`node --test` 退出码 1、stderr 为空、失败形态均为 `failureType: 'testCodeFailure'` + `code: 'ERR_ASSERTION'`（有效断言红灯），各例基线断言（refine done 成功、合回成功、swift --filter 真实发起）先于形态断言通过，红灯全部落在 EXPECT 形态断言上。当前实测的缺陷输出：`^(?:Plugin/tupleInjectionRequiresRevocation)$`、`^(?:AlphaTests/testExample|AlphaTests/testAnotherExample)$` 等（锚点 + 斜杠 + 正则交替），与 README 复现步骤一致。

## 场景登记

Swift 登记引用会经过的通道逐条列出。Bug 条目场景无法以 SPEC 编号闭合（核验器已知缺口，BUG-20261215-002），对应关系经「未覆盖范围」留账：由本单红灯用例守护的通道在结论中点名守护用例。

- SCEN-01 分析上报核验通道（atb refine done → i_verifyRefineTests，Swift 引用按目标过滤执行）：由 EXPECT-01 / EXPECT-02 / EXPECT-03 的红灯用例 SC-01、SC-02、SC-03 守护。（处置：UC-01）
- SCEN-02 合回前验证通道（atb report → i_runCloseoutChecks）：由 EXPECT-01 / EXPECT-04 的红灯用例 SC-04 守护（report 阶段实参观测过滤实参）。（处置：UC-02）
- SCEN-03 合回后复验通道（atb loop mergeback → i_runCloseoutChecksAsync）：由 EXPECT-01 / EXPECT-04 的红灯用例 SC-04 守护（mergeback 阶段实参观测过滤实参）。（处置：UC-02）
- SCEN-04 合回后全量验证通道（swift test / swift package atb-lintest，不带 --filter）。（处置：UC-03）
- SCEN-05 登记检查通道（case-registration 判定 Swift 测试文件位置，i_isSwiftTestFilePath）。（处置：UC-04）

## 未覆盖范围

- UC-01 分析上报核验通道的场景覆盖（SCEN-01）。（结论：由本单新增红灯用例 SC-01、SC-02、SC-03 守护——Bug 条目场景无法以 SPEC 编号闭合（核验器已知缺口，BUG-20261215-002），对应关系在此留账；三例现红，修复后转绿即验收。）
- UC-02 合回前验证与合回后复验通道的场景覆盖（SCEN-02 / SCEN-03）。（结论：由本单新增红灯用例 SC-04 守护——同 UC-01 口径留账；该例断言同时覆盖两阶段的过滤实参形态，现红，修复后转绿即验收。）
- UC-03 合回后全量验证通道（SCEN-04）。（结论：不处理——全量验证命令选择不在本单改动范围，REQ-20261215-002 的 SC-08 / SC-09 既有用例已覆盖，本单改动不触及该通道。）
- UC-04 登记检查通道（SCEN-05）。（结论：不处理——测试文件位置判定 i_isSwiftTestFilePath 本单不改、行为不变，本单用例装配已实际经过该判定，无独立行为可验收。）
- 真实 Swift 工具链的字面量命中（README 复现步骤第 5 步实测表）在本仓库测试环境中无法直接执行（swift 命令经边界承接），按实测事实固化为形态断言：过滤实参必须是真实测试 ID（`ATBSwiftLintTests.方法()` 形态）的字面子串——白名单字符集 + 点号连接 + 无锚点/元字符；开发轮如需在真实包上复验，按 README 复现步骤在 atb-swift-lint 上人工执行 `swift test --filter` 核对（已列入 README 验收条件，属人工动作）。

## 具体用例

### EXPECT-01 测试目标名取自 Package.swift 声明的测试 target：登记的 Swift 用例文件位于某个测试 target 的声明 path 目录（含其全部子目录）内时，测试目标名取该 target 在 Package.swift 里声明的名称，不取 Tests/ 下第一段子目录名。【前置环境】Package.swift 只声明一个测试 target ATBSwiftLintTests（path 为 Tests）、登记文件在 Tests/Plugin/Rules/ 子目录（atb-swift-lint 真实形态），任务设置 testing.testDirs 与 testing.swiftTargets 均为空。【系统触发】atb refine done 分析核验、atb report 合回前验证与 atb loop mergeback 合回后复验构造 swift test --filter 命令。【预期结果】推导出的测试目标名为 ATBSwiftLintTests（不再是 Plugin），过滤实参携带 ATBSwiftLintTests、不携带 Plugin，由红灯用例 SC-01、SC-04 守护。【边界】任务设置 testing.testDirs 的测试目录判定（i_isSwiftTestFilePath）不属目标名推导，行为不变。

核心场景：复刻 atb-swift-lint 现场形态——Package.swift 的测试 target 用 path 覆盖整个 Tests 目录，测试文件按子目录分区存放；当前实现取子目录名当目标名，导致过滤表达式与真实测试 ID 对不上。SC-01 覆盖分析核验通道，SC-04 覆盖合回通道（见 EXPECT-04 节）。

#### 正常流程

##### SC-01 分析核验路径：目标名取自 Package.swift 声明、过滤实参为字面量

前置数据：atb-swift-lint 真实形态的内存项目——Package.swift 单一测试 target `ATBSwiftLintTests`（path 为 `Tests`），登记文件 `Tests/Plugin/Rules/ATBLintestNoLitenviCleanupInTestTests.swift` 含方法 `tupleInjectionRequiresRevocation`，条目用例文档登记该引用；任务设置 testDirs / swiftTargets 均为空（与真实复现环境一致）。

真实入口操作：模拟 Agent 经宿主终端工具执行 `atb refine next` 写入文档后 `atb refine done`，Swift 引用按 Swift 运行器核验（swift 命令在边界承接并返回红灯，核验流程本身应走通）。

明确预期：`refine done` 成功且 swift `--filter` 真实发起（基线）；过滤实参包含 `ATBSwiftLintTests.tupleInjectionRequiresRevocation`（点号连接），不包含从子目录推导的 `Plugin`；每条实参为字面量形态（无 `^`/`$` 锚点与正则元字符，白名单 `[A-Za-z0-9_.()]`）。

独立观测：swift 命令账本（argv）——不经 swift 真实执行，仅核验 ATB 构造的实参形态。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs",
  "method": "testRefineFilterUsesManifestTarget"
}
```

### EXPECT-02 任务设置 testing.swiftTargets 声明作为目标名来源：Package.swift 推导不出登记文件所属测试 target 时，目标名取任务设置 testing.swiftTargets 的声明值（该字段此前完全未被读取），声明值是项目里真实存在的测试 target 名。【前置环境】Package.swift 保留 litenvi-swift 依赖但推导不出覆盖登记文件的测试 target，任务设置声明 testing.swiftTargets 为 ATBSwiftLintTests，登记文件在 Tests/Plugin/Rules/ 子目录。【系统触发】atb refine done 分析核验构造 swift test --filter 命令。【预期结果】推导出的测试目标名为 ATBSwiftLintTests，过滤实参携带 ATBSwiftLintTests、不携带从文件路径猜出的子目录名，由红灯用例 SC-02 守护。【边界】Package.swift 能推导出目标时按其声明推导；两个来源都推导不出时按 EXPECT-04 的退化口径处理。

核心场景：Package.swift 无法回答「登记文件属于哪个测试 target」时，任务设置里已有的 swiftTargets 字段必须补位——该字段在当前实现里完全没有被读取。

#### 正常流程

##### SC-02 Package.swift 无覆盖测试 target 时以 swiftTargets 声明补位

前置数据：Package.swift 保留 litenvi-swift 依赖但 `targets: []`（推导不出目标）；登记文件与引用同 SC-01；任务设置 `testing.swiftTargets: ['ATBSwiftLintTests']`。

真实入口操作：同 SC-01（refine next → 写文档 → refine done）。

明确预期：`refine done` 成功且 swift `--filter` 真实发起（基线）；过滤实参包含声明的 `ATBSwiftLintTests.tupleInjectionRequiresRevocation`，不包含 `Plugin`；实参为字面量形态。

独立观测：swift 命令账本（argv）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs",
  "method": "testRefineFilterUsesDeclaredSwiftTargets"
}
```

### EXPECT-03 过滤表达式按字面量构造、能在真实工具链命中：swift test --filter 的过滤实参按真实测试 ID 形态构造——测试目标名与登记方法名用点号连接（如 ATBSwiftLintTests.tupleInjectionRequiresRevocation），不以 ^、$ 锚定，不转义正则元字符（不出现反斜杠转义），不用斜杠连接目标与方法，不使用 .* 等正则量词。【前置环境】任一登记了 code-ref-swift 引用的 SwiftPM 项目。【系统触发】分析核验与合回验证构造 swift test --filter 命令。【预期结果】每条过滤实参形如「目标.方法」（退化场景下为「方法」），是真实测试 ID（ATBSwiftLintTests.方法() 形态）的字面子串——对照复现步骤第 5 步实测表落在「命中」一侧，由红灯用例 SC-03、SC-04 守护。【边界】真实工具链的字面量命中以复现步骤第 5 步实测为事实依据；本仓库测试环境 swift 命令经边界承接，不真实执行 swift。

核心场景：字面量形态是本单的核心验收——当前实现把实参拼成 `^(?:目标/方法|…)$` 正则，而真实工具链按字面子串匹配，必然零匹配。形态断言（白名单 + 点号连接）内嵌在 SC-01～SC-04 每一例中；本节以 SC-03 为主说明，SC-01 / SC-04 关联同形态断言。

#### 正常流程

##### SC-03 登记方法全部入参、同名方法不混淆且形态为字面量

前置数据：Package.swift 声明缺省布局两个测试 target（AlphaTests、BetaTests）；Alpha 目标登记 `testExample`、`testAnotherExample` 两方法，Beta 目标登记同名 `testExample`，三处引用全部登记。

真实入口操作：同 SC-01（refine next → 写文档 → refine done）。

明确预期：`refine done` 成功且两个目标的过滤调用均真实发起（基线）；过滤实参中能分别找到携带 `AlphaTests.testExample`、`AlphaTests.testAnotherExample`、`BetaTests.testExample` 的条目（三个登记方法全部入参、互不混淆）；没有一条实参同时携带两个目标的同名方法（字面量匹配下合并必然漏跑）；每条实参通过字面量形态白名单。

独立观测：swift 命令账本（argv）。本例同时服务 EXPECT-04 的同名方法不混淆预期（主分组 EXPECT-03，统计只计一次）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs",
  "method": "testRefineFilterCoversAllMethods"
}
```

### EXPECT-04 登记方法全部真实执行、同名方法不混淆：每个登记的 Swift 方法都以过滤实参传给 swift test 并在输出中确认执行；同一测试目标的多个登记方法不因合并成一条表达式而丢失（字面量匹配下一条表达式承载不了多个方法，允许多条 --filter 实参或多条命令）；不同测试目标中的同名方法得到互不相同的过滤实参、不合并混淆。【前置环境】登记了目标 Alpha 的 testExample、testAnotherExample 与目标 Beta 的同名 testExample（SC-03 场景），以及同一目标 ATBSwiftLintTests 下两个登记文件各一个方法（SC-04 合回场景）。【系统触发】atb refine done 分析核验与 atb loop mergeback 合回验证。【预期结果】过滤实参中能分别找到携带 AlphaTests.testExample、AlphaTests.testAnotherExample、BetaTests.testExample 的条目且三者互不相同；同一目标的两个方法分别入参、没有一条实参同时携带两个方法；退化场景（Package.swift 与 swiftTargets 都推导不出目标）按文件分组、过滤实参退化为方法名字面量（无锚点、无转义、不带目标限定），零匹配检测口径不变，由红灯用例 SC-03、SC-04 守护。【边界】零匹配检测与失败原因可定位的口径不变（护栏）。

核心场景：合回路径（report 合回前验证 + loop mergeback 合回后复验）与全入参验收——同一测试目标的多个登记方法都要真实入参，当前实现把同一 target 的两个文件按子目录拆成两组、各带锚点表达式，修复后应归入同一目标、逐方法入参。

#### 正常流程

##### SC-04 合回路径：同一目标多个登记方法全部入参、目标名取自声明

前置数据：Package.swift 同 SC-01（单一测试 target `ATBSwiftLintTests`、path 为 `Tests`）；同一 target 下两个登记文件（`Tests/Plugin/Rules/…` 与 `Tests/Config/…`）各含一个登记方法（`tupleInjectionRequiresRevocation`、`testConfigLoads`），两处引用全部登记；swift 装配为通过（✔ 记录含两方法、退出码 0，零匹配判定放行）。

真实入口操作：模拟 Agent 经宿主终端工具执行 `atb loop next` → `claim` → 写条目文档 → `report`（合回前验证）→ `run receipt` → `atb loop mergeback`（合回后复验）。

明确预期：合回前后两阶段验证通过、条目正常合回（基线）；两个登记方法都出现在过滤实参中且各携带 `ATBSwiftLintTests.<方法>`；不携带 `Plugin`；没有一条实参同时携带两个方法；实参为字面量形态。

独立观测：swift 命令账本（argv）与 mergeback JSON 结果（failed/merged）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs",
  "method": "testMergebackFilterCoversAllMethods"
}
```
