# 测试用例 — BUG-20261225-001

本单只登记与验证「批量调用参数名与结构化结果消费对齐 atb-lintest 真实契约」这一新行为的红灯用例；合回复验入口、回退路径、五类结论分类等既有行为不在本单新登记，由修订后的既有用例继续守护（见下方用例影响）。

## 用例统计

- **总数**：本单登记 6 条红灯用例（SC-01 ～ SC-06），全部在 `scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs`，经模拟 Agent 驱动真实 `atb.mjs`（loop next → claim → report → receipt → mergeback，合回前验证与合回后复验两阶段各执行一轮）真实执行。
- **各预期行为对应用例**：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-03；EXPECT-04 → SC-04；EXPECT-05 → SC-05（缺失形态由修订后的 REQ-20261224-005 SC-04 既有用例继续守护）；EXPECT-06 → SC-06。
- **涉及文件与方法**：见各 SC 的 code-ref-js 引用块；结果文件真实协议形态（对象 `atb-lintest-filter-result/1`、cases 记录 identifier/resolved/status）以上游 `Plugins/ATBLintest/FilterResultReport.swift` 为准。
- **环境边界**：看板数据与项目文件落 lite 内存卷，Git 用 lite-cmd-git 真命令；swift 在外部命令边界承接——夹具按**真实插件契约**装配（只认 `--result-json` 并写出对象形态结果文件；对未知参数 `--filter-result-json` 按插件共享入口真实形态报配置错误「新版配置使用 lint [任务名]、test [任务名]、test [任务名] --only-testing <用例> 或 --filter <用例标识>。」退出码 1，复现 BUG 现场形态）；命令账本（argv、cwd）作参数形态与留痕观测面，结果文件内容作逐方法证据观测面。
- **执行命令**：`node --test scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs`（当前为红灯，开发完成后转绿）；lint：`npm run lint`。

## 用例影响（既有用例修订）

本单把「参数名 + 结果文件格式」的行为规格从夹具契约改为插件真实契约，按真实契约反查全部受影响的既有用例并已直接修订（夹具与断言同步按真实协议改写，断言强度不弱化；修订后这些用例在本单修复前的实现上为红灯，修复后转绿——REQ-20261224-005 README「待确认」预留的「按实际契约修订夹具与断言」即落到此处）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261224-005 SC-01 合回验证同提交登记方法合并为一次插件批量调用 | swift-batch-closeout-req-20261224-005.test.mjs / testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall | EXPECT-01 / EXPECT-02 | 批量判定实参（--filter-result-json → --result-json）、结果文件断言（数组 → 对象协议） | 修订：夹具与断言按真实契约 | `node --test scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs` |
| REQ-20261224-005 SC-02 跨目标登记方法并入同一次批量调用并按标识绑定任务 | 同文件 / testBatchCloseoutCarriesCrossTargetFiltersInOneCall | EXPECT-02 | task 绑定断言改按 cases 记录字段 | 修订：同上 | 同上 |
| REQ-20261224-005 SC-03 结构化结果缺记录只对缺失方法报告并阻断合回 | 同文件 / testBatchCloseoutBlocksWhenMethodMissingFromResult | EXPECT-04 | 缺记录形态改按 cases（缺失记录 / not-found 词形） | 修订：同上 | 同上 |
| REQ-20261224-005 SC-04 结果文件缺失无可信证据阻断且不回退逐方法 | 同文件 / testBatchCloseoutBlocksWhenResultFileMissing | EXPECT-05 | 断言不变，夹具批量判定实参更名 | 修订：仅夹具 | 同上 |
| REQ-20261224-005 SC-05 旧插件拒绝批量参数回退逐方法路径并留痕 | 同文件 / testBatchCloseoutFallsBackPerMethodOnPluginRejection | EXPECT-06 | 拒绝文本改 `Unknown option --result-json`（旧插件拒绝的参数随修复后实际发出的参数变化）；账本过滤同步 | 修订：同上 | 同上 |
| REQ-20261224-005 SC-06 批量下真实断言失败保留失败且不自动重跑 | 同文件 / testBatchCloseoutKeepsRealFailureWithoutCompatRerun | EXPECT-03 | failed 记录改按真实 `status: "failed"` + `failure` 明细 | 修订：同上 | 同上 |
| REQ-20261224-005 SC-07 litenvi-swift iOS 实况凭结构化结果放行且零匹配为 0 | 同文件 / testBatchCloseoutMapsRegisteredIdsToSlashFormRecords | EXPECT-02 | iOS 记录改按真实字段（task ios、framework swift-testing、engine/destination） | 修订：同上 | 同上 |
| REQ-20261222-003 SC-02 合回验证对 atb-swift-lint 依赖项目走插件范围入口 | lintest-range-req-20261222-003.test.mjs / testMergebackRoutesPluginEntryForLintestDependency | EXPECT-01 | 结果文件实参断言 `--filter-result-json` → `--result-json` | 修订：夹具与断言按真实契约 | `node --test scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` |
| BUG-20261223-005 SC-02 CLI 合回识别长输出末尾的登记方法 | 同文件 / testMergebackRecognizesLateSwiftEvidence | EXPECT-02 | batch 槽写文件契约（数组 → 对象） | 修订：仅夹具 | 同上 |
| BUG-20261224-007 Swift 合回 CLI 分别列出编译失败及后续零匹配 | 同文件 / testMergebackListsMixedSwiftFailures | EXPECT-06 | 批量拒绝文本改 `Unknown option --result-json` | 修订：仅夹具文本 | 同上 |
| REQ-20261216-012 SC-01 ～ SC-04（全量 / 红灯核验 / 合回 / 重跑按模式路由） | swift-mode-routing-req-20261216-012.test.mjs / testFulltestModeRequiresBothDependencies、testRefineVerificationUsesModeEntry、testMergebackVerificationUsesModeEntry、testBatchRerunUsesModeEntry | EXPECT-01 / EXPECT-02 | 用例断言不直接引用参数名；批量分支恒走缺省装配，缺省装配的参数名与文件契约随夹具变化 | 修订：仅夹具（缺省批量装配改真实协议） | `node --test scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs` |
| BUG-20261221-011 SC-01 ～ SC-05（suite 链实参）与显示名证据用例 | swift-suite-filter-bug-20261221-011.test.mjs / testRefineFilterUsesSuiteChain、testMergebackFilterUsesSuiteChain、testMergebackFilterUsesNestedChain、testMergebackFilterUsesXCTestChain、testBatchRerunUsesSuiteChain、testMergebackRecognizesSwiftDisplayName | EXPECT-01 / EXPECT-02 | 同上：仅夹具缺省批量装配变化，实参与证据断言口径不变 | 修订：仅夹具 | `node --test scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` |

不受影响核查：`swift-display-name-file-bug-20261222-012`、`swift-parameterized-output-bug-20261222-013`、`swift-stack-req-20261215-002` 为 V1 形态或全量验证世界，不经批量装配（夹具无 batch 槽）；UI 侧复验 / 手动执行用例不经 `i_runCloseoutChecks` 批量路径——均不修订。逐方法手动执行入口（i_testOne）不经批量装配，不受影响。

## 具体用例

### EXPECT-01 批量调用实参用插件真实支持的参数形态（正常流程）

前置环境：已接入 atb-lintest（V2）项目；条目登记 1 条以上 Swift 关联用例；进入合回前验证、合回后复验或清理复验任一阶段。触发：该验证阶段执行到 Swift 登记方法。预期结果：发出的批量调用为 `swift package --disable-sandbox atb-lintest --filter <标识1> --filter <标识2> … --result-json <结果文件>`——结果文件参数用插件真实支持的 `--result-json`，不再发出 `--filter-result-json`；全部登记标识按每标识一个 `--filter` 实参携带、互不合并；结果文件是本次调用的独立文件，保存在该次验证的运行记录目录内。验收条件：命令账本留痕的批量调用条目 argv 含 `--result-json` 实参、不含 `--filter-result-json`；两阶段各恰好一次批量调用。

#### 正常流程

##### SC-01 三条登记方法的批量调用带 --result-json 实参且全程无 --filter-result-json

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs",
  "method": "testBatchCallCarriesPluginResultJsonArgument"
}
```

### EXPECT-02 结构化结果按插件真实协议逐方法核对、齐全即放行（正常流程）

前置环境：EXPECT-01 的批量调用被插件正常执行，插件按真实协议写出结果文件。触发：批量调用结束后看板核对执行证据。预期结果：看板按对象形态消费结果文件——顶层为 `{ schema, outcome, requested, tasks, counts, cases }`（schema 为 `atb-lintest-filter-result/1`）；逐方法核对按 `cases` 记录与登记标识做等价形态映射（记录 `identifier` 为原始实参形态 `目标.类型链/方法`、`resolved` 为斜杠规范形态 `目标/类型链/方法`，任一形态可对应）；每条登记方法在 `cases` 中有唯一记录且 `status` 为 `passed`、命令退出码为 0 时，该方法有可信通过证据；终端只有「筛选用例定性」等摘要行、没有逐条 ✔ 通过行时，凭结构化结果确认执行并放行，不补记零匹配。验收条件：合回放行（merged）；命令账本无零匹配补记条目；结果文件原样保留在运行记录目录。

#### 正常流程

##### SC-02 终端只有摘要行时凭真实协议结果文件放行且无零匹配补记

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs",
  "method": "testStructuredReportOfRealContractPassesMergeback"
}
```

### EXPECT-03 失败记录按真实协议阻断并逐方法点名（异常流程）

前置环境与触发：同 EXPECT-02，但部分登记方法的记录 `status` 为 `failed`（`failure` 明细为断言或基础设施失败）。预期结果：该方法无可信通过证据，合回被拦截；失败结论分类「断言失败」并逐方法点名失败标识，注明所用命令与退出码；通过方法的通过证据保留；不得解释成版本不兼容，不得自动回退逐方法重跑。验收条件：合回被拦截（merged 为 0）；结论含「断言失败」与失败方法标识；全程无逐方法回退调用。

#### 异常流程

##### SC-03 真实协议 failed 记录阻断合回并分类断言失败

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs",
  "method": "testFailedCaseRecordBlocksMergebackWithPerMethodVerdict"
}
```

### EXPECT-04 缺失 / 未执行 / 与请求不符不给可信证据且不回退（异常流程）

前置环境与触发：同 EXPECT-02，但登记方法在 `cases` 中无对应记录，或其记录 `status` 为 `not-found` / `not-executed` / `skipped`；或 `cases` 含登记标识之外的记录。预期结果：涉事方法无可信通过证据，合回被拦截；失败结论只对缺失 / 未执行方法逐条点名（注明未执行或零匹配类词形），不因其他方法通过而放行；结果文件与请求不符时同样不给可信证据；均不回退逐方法路径。验收条件：合回被拦截（merged 为 0）；结论点名涉事方法；全程无逐方法回退调用。

#### 异常流程

##### SC-04 not-found 记录只对涉事方法报告无执行证据并阻断

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs",
  "method": "testNotFoundCaseRecordBlocksMergebackWithoutFallback"
}
```

### EXPECT-05 结果文件缺失或损坏无可信证据阻断且不回退（异常流程）

前置环境与触发：同 EXPECT-02，但结果文件未写出、内容非 JSON、或不是真实协议的对象形态（例如仍是旧夹具契约的数组形态）。预期结果：各登记方法均无可信通过证据，合回被拦截；结论注明结构化结果缺失（未写出）或损坏（不可解析 / 形态不符）及结果文件路径；命令非零退出且输出呈既有五类分类时按既有分类落痕；不据此回退逐方法——只有输出明确呈插件能力缺失形态时才按 EXPECT-06 回退。验收条件：合回被拦截（merged 为 0）；结论注明结构化结果缺失或损坏；全程无逐方法回退调用。

#### 异常流程

##### SC-05 非真实协议形态（数组）的结果文件判损坏并阻断不回退

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs",
  "method": "testLegacyArrayShapedResultFileBlocksAsUnparsable"
}
```

### EXPECT-06 旧插件明确拒绝新参数时回退逐方法并留痕（异常流程）

前置环境与触发：同 EXPECT-02，但插件版本确不支持批量筛选或结果文件参数，输出呈既有「插件能力缺失」形态（如 `Unknown option --result-json`）。预期结果：回退既有逐方法路径——每条登记方法一条范围命令、按命令输出核对执行证据；回退原因与被拒调用原文随命令账本与验证报告留痕；回退路径里的真实失败照常阻断；实际用例失败不被解释成版本不兼容、不自动重跑。验收条件：先发起一次带 `--result-json` 的批量调用被拒后回退；逐方法命令覆盖全部登记标识；被拒调用条目随账本留痕。

#### 异常流程

##### SC-06 旧插件拒绝 --result-json 时回退逐方法、留痕并放行

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs",
  "method": "testOldPluginRejectionOfResultJsonFallsBackPerMethod"
}
```

## 场景登记

- SCEN-01：V2 项目合回前验证与合回后复验各发起一次带 `--result-json` 的批量调用，按真实协议结果文件逐方法核对后放行合回（对应：EXPECT-01 EXPECT-02 SC-01 SC-02）。
- SCEN-02：批量调用结果含 `failed` 记录，断言失败逐方法点名、合回拦截、不自动重跑（对应：EXPECT-03 SC-03）。
- SCEN-03：批量调用结果含 `not-found` 记录（或 cases 缺记录 / 含请求之外记录），只对涉事方法报告无执行证据、合回拦截、不回退（对应：EXPECT-04 SC-04）。
- SCEN-04：结果文件缺失（修订后的 REQ-20261224-005 SC-04 守护）或形态损坏（非对象协议，SC-05），无可信证据阻断且不回退（对应：EXPECT-05 SC-05）。
- SCEN-05：旧插件明确拒绝 `--result-json` 参数，回退逐方法路径、留痕、回退路径通过后放行（对应：EXPECT-06 SC-06）。

## 未覆盖范围

- **UC-01 真实插件端到端联调**：索引构建耗时对照、macOS / iOS 任务取证、`筛选用例定性` 真实输出与 `.xcresult` 取证形态，本仓测试世界无 Swift 工具链无法自动化；沿 REQ-20261224-005 SPEC-05 口径在开发合回后于 litenvi-swift 现场以真实插件版本实测并记入该条目 test-report.md。（结论：已答复——REQ-20261224-005 SPEC-05 既有口径已明确由开发合回后的现场实测承担；落实：本单开发合回后在 litenvi-swift 现场以真实插件版本实测并记入条目 test-report.md，分析阶段不再另立单）
- **UC-02 清理复验与失败复验入口的专用用例**：两入口（`atb worktree-cleanup --at-current`、重试收口）与 loop mergeback 共用同一执行体（`worktree.mjs` 调 `i_runCloseoutChecks` / `i_runCloseoutChecksAsync`，本单改动自动生效），不设专用用例；既有复验入口用例（REQ-20261216-012 SC-03、REQ-20261222-003 SC-02）继续覆盖路由行为。（结论：不处理——两入口与 loop mergeback 共用同一执行体、无独立行为差异，本单改动自动生效，无需专用用例或另立单）
