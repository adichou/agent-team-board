# 测试用例 — BUG-20261201-008 定时测试失败：长标题在 Agent 自动收口提交中完整保留 等 16 条用例

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本单的红灯合同分两类：既有失败用例（修复对象，保持原断言强度）＋ 本单新增的机制红灯用例（EXPECT-04）。

## 用例统计

- **总数**：登记红灯 11 例 = 既有失败用例 9 例（SC-B8-01 ~ SC-B8-09，修复后须转绿）＋ 本单新增 2 例（SC-B8-10 / SC-B8-11，当前红、实现后转绿）。全部为真实行为黑盒用例（lite 链真实页面 + 生产前后端 + 命令边界替身），无占位断言。
- **非本单范围（不登记，如实说明）**：当次运行 16 条中的另外 9 条（build-beta-boundary 5 条 + SC-WN 4 条）是 REQ-20261001-002 分析阶段登记/修订的预期红灯，属在途条目开发范围；其修复完成后自然转绿，本单不重复登记（护栏口径：登记了反而与本单修复目标混淆）。
- **文件与分区**：
  - 既有：`scripts/tests/ui/batch/batch-agent.test.mjs`（ui，1 例）、`scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs`（ui，2 例）、`scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs`（ui，6 例）。
  - 新增：`scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs`（ui）——清单入口 `package.json` bin `atb`（scripts/atb.mjs），UI 启动 `i_openBoard`（spawn `node scripts/atb.mjs serve` + liteBrowser 导航）；命令边界：`mgr.t_defineUserCommand('npm')` 替身返回受控 TAP，`mgr.command('node')` 只截获 `--test` 重跑；时钟边界：lite-timer register 注入 cron-tasks.mjs。
- **各预期行为用例数**：EXPECT-01 长标题收口保留 → SC-B8-01（1 例）；EXPECT-02 分析上报夹具合规 → SC-B8-02 / SC-B8-03（2 例）；EXPECT-03 检视场景与用例保护自洽 → SC-B8-04 ~ SC-B8-09（6 例）；EXPECT-04 定时登记归属与完整登记 → SC-B8-10 / SC-B8-11（2 例）。
- **本轮实际执行结果**（2026-12-01，dev 最新工作区，命令与退出状态如实记录）：
  - `npx eslint scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs --max-warnings 0` → 通过（零诊断）。
  - `node --test scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs` → 2 例全红（SC-B8-10、SC-B8-11，均 `ERR_ASSERTION` 有效断言红灯——归属失效 / 截断漏计，作为开发输入）。
  - `node --test scripts/tests/ui/batch/batch-agent.test.mjs` → 12 例 11 绿 1 红（红：SC-B8-01）。
  - `node --test scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs` → 4 例 2 绿 2 红（红：SC-B8-02、SC-B8-03）。
  - `node --test scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` → 6 例全红（SC-B8-04 ~ SC-B8-09）。
  - 覆盖率：未测量（未运行 test:coverage，不宣称数字）。
- **用例影响（既有用例修订）**：无。既有 9 例是被修复对象，断言一字不改（README EXPECT-01~03「不可改变」条款）；本单不新增对既有用例的修订，影响表为空表。
- **未覆盖范围**（如实说明）：`f_attributeFailure` 的方法名第二路归属（test-cases 方法名索引与 TAP 用例标题天然不一致，索引基本不命中）不在本单修复口径内，仅在 design.md 记录观察；TAP 其余字段（`failureType`、`duration_ms`）不参与断言；变异测试阶段（REQ-20261127-001）在本单场景里经既有用例守护，不重复立例。

## 具体用例

### EXPECT-01 真实回归：收口提交主题完整保留长标题

#### 正常流程（修复后转绿的既有红灯）

##### SC-B8-01 长标题在 Agent 自动收口提交中完整保留

- 对应预期：EXPECT-01（主题 `doc: <完整标题> <单号>` 逐字保留，单号在尾；页面无待人工确认卡）。
- 前置数据：mock 项目 git dev 分支 + 一条已计划长标题需求（标题 25 个汉字）。
- 真实入口操作：批量任务启动 → Agent `batch next` / `claim` → 在认领工作区追加 README → `report --run` → `run receipt reported` → 系统自动收口合回 dev。
- 明确预期：`git log --format=%s` 恰含 `doc: 分支浏览页面中的 main 分支通过发布流程推送的文字删掉 REQ-20261001-011`；回执 autoCommit.status=committed；页面无确认卡。
- 独立观测：git 提交主题清单（不经返回值字段互证）＋ 页面确认卡计数。
- 实际文件/方法：`scripts/tests/ui/batch/batch-agent.test.mjs` `test_长标题在_Agent_自动收口提交中完整保留`。
- 本轮结果：红（提交主题断言 expected true / actual false；12-01 上报链路改造后回归，11-30 运行尚绿）。

```code-ref-js
{"path":"scripts/tests/ui/batch/batch-agent.test.mjs","method":"test_长标题在_Agent_自动收口提交中完整保留"}
```

### EXPECT-02 分析上报夹具符合现行测试纪律

#### 正常流程（修复后转绿的既有红灯）

##### SC-B8-02 最近一次成功上报覆盖旧摘要且重读不重跑

- 对应预期：EXPECT-02（样本项目满足现行 lint 全部规则；refine done 真实核验通过；基本信息摘要展示与「刷新读账本不重跑」断言不变）。
- 前置数据：模拟临时项目（真实依赖链接）+ 已接受「账本条目」；样本测试文件由夹具 `f_SOURCE` 生成。
- 真实入口操作：两轮 `refine next` → 编辑 README/test-cases（code-ref-js 登记）→ `refine done` 真实核验；详情页打开、刷新。
- 明确预期：两轮核验各执行一轮登记用例；详情只显示最新一轮 2 条执行、2 条预期红灯；刷新后一致；重读不重跑。
- 独立观测：node --test 命令账本（次数与 `--test-name-pattern` 选择）＋ refine 运行账本 JSON ＋ 页面基本信息字段文本。
- 实际文件/方法：`scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs` `testLatestCompletedAnalysis`。
- 本轮结果：红（模拟项目 refine done 核验被 `atb/no-missing-test-comment` 拦下——样本注释缺单号，核验未成功）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs","method":"testLatestCompletedAnalysis"}
```

##### SC-B8-03 未完成核验保留上轮结果

- 对应预期：EXPECT-02（同上夹具合规口径）；第二轮核验被注入 SIGTERM 取消时，看板显示上轮有效结果，取消轮独立记失败。
- 前置数据：同 SC-B8-02；第二轮 `node --test` 注入取消信号。
- 真实入口操作：两轮上报，第二轮核验被取消；打开需求详情。
- 明确预期：详情显示上轮 1 条执行、1 条预期红灯；取消轮在账本记失败；上轮账本对象不被改写。
- 独立观测：页面基本信息字段 ＋ refine 运行账本两个 run.json ＋ 命令账本。
- 实际文件/方法：同文件 `testRejectedAnalysisKeepsCompletedResult`。
- 本轮结果：红（同 SC-B8-02，核验被 lint 拦下未走到取消分支的预期展示）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs","method":"testRejectedAnalysisKeepsCompletedResult"}
```

### EXPECT-03 检视报告场景与用例保护策略一致

#### 正常流程（修复后转绿的既有红灯）

##### SC-B8-04 用例外代码判定护栏保留文件归类和计数

- 对应预期：EXPECT-03（夹具用例变更通路与用例保护自洽；报告对「仅辅助变更 / 辅助与用例同改 / 独立辅助文件变更 / 仅新增用例」归类计数不变）。
- 前置数据：已接受条目 + 种子测试/配置/辅助文件；认领后于工作区制造三类变更（含用例外代码变更）并提交。
- 真实入口操作：真实 `claim` → 工作区变更 → `report` → 详情页「生成检视」→ 检视页签。
- 明确预期：report 成功不被用例保护拦截；报告四类场景归类与计数准确，独立辅助文件有提示。
- 独立观测：dev-changes.md 报告 JSON 块 ＋ 页面报告行文本。
- 实际文件/方法：`scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` `testExistingOutsideCaseClassification`。
- 本轮结果：红（report 被「用例保护检查未通过：发现 3 个已确认测试用例被修改或删除」拦下，exit 1）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testExistingOutsideCaseClassification"}
```

##### SC-B8-05 用例明细分框并提示用例外代码变化

- 对应预期：EXPECT-03（报告用例明细分框展示、用例外代码变化提示文案不变）。
- 前置数据 / 入口操作：同 SC-B8-04。
- 明确预期：报告用例明细区域分框；辅助代码变化在用例行有提示。
- 独立观测：dev-changes.md ＋ 报告弹层左栏分组。
- 实际文件/方法：同文件 `testCaseDetailsSections`。
- 本轮结果：红（同前，report 被用例保护拦截）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testCaseDetailsSections"}
```

##### SC-B8-06 测试差异把同处旧行和新行放在一起

- 对应预期：EXPECT-03（测试用例差异弹层同处旧/新行并排，顺序不变）。
- 前置数据 / 入口操作：同 SC-B8-04；打开测试差异详情弹层。
- 明确预期：左栏按文件分组、右栏并排差异行，顺序与文案保持。
- 独立观测：报告弹层 DOM 文本。
- 实际文件/方法：同文件 `testOrderedTestDiff`。
- 本轮结果：红（同前）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testOrderedTestDiff"}
```

##### SC-B8-07 配置差异沿用同一种文件内顺序

- 对应预期：EXPECT-03（配置类差异与测试差异同一文件内排序口径）。
- 前置数据 / 入口操作：同 SC-B8-04；打开配置差异详情弹层。
- 明确预期：配置差异行的文件内顺序与测试差异一致。
- 独立观测：报告弹层 DOM 文本。
- 实际文件/方法：同文件 `testOrderedConfigurationDiff`。
- 本轮结果：红（同前）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testOrderedConfigurationDiff"}
```

##### SC-B8-08 复制结果保留区域标题提示和差异顺序

- 对应预期：EXPECT-03（复制报告内容保留区域标题、提示与差异顺序；当次定时运行漏登记的 2 条之一）。
- 前置数据 / 入口操作：同 SC-B8-04；触发复制。
- 明确预期：复制剪贴内容含区域标题与差异顺序原样。
- 独立观测：剪贴板内容（lite 环境）。
- 实际文件/方法：同文件 `testCopyCaseAndDiffDetails`。
- 本轮结果：红（同前；当次运行因输出截断未登记本条，本单补记）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testCopyCaseAndDiffDetails"}
```

##### SC-B8-09 新增删除和长差异在独立代码区展示

- 对应预期：EXPECT-03（新增/删除/长差异的代码区展示与文件边界；当次定时运行漏登记的 2 条之一）。
- 前置数据 / 入口操作：同 SC-B8-04（含 2010 行长差异文件）；打开对应弹层。
- 明确预期：新增/删除与长差异在独立代码区展示，文件边界正确。
- 独立观测：报告弹层 DOM 文本。
- 实际文件/方法：同文件 `testDiffFileBoundaries`。
- 本轮结果：红（同前；当次运行因输出截断未登记本条，本单补记）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testDiffFileBoundaries"}
```

### EXPECT-04 定时登记机制如实归属与完整登记

#### 正常流程

##### SC-B8-10 新版TAP字段归属排除预期红灯

- 对应预期：EXPECT-04 正常流程（`location:` / `stack:` 字段可解析，文件名归属命中计划内条目 → 预期红灯排除、不重跑、不提 Bug；旧 `at:` 格式继续兼容，兼容面由既有用例 cron-run-failure-req-20261030-001 守护）。
- 前置数据：mock 项目 + 种子已计划条目 REQ-20261201-101；npm 替身返回新版字段形态 TAP（真实 Node 当前输出形态，无 `at:` 字段）。
- 真实入口操作：POST /api/cron-tasks 建任务 → 推进到触发分钟 → 运行落账本。
- 明确预期：失败明细 1 条且 excluded=true、itemId=REQ-20261201-101、itemStatus=planned、excludedCount=1；零重跑；零 Bug。
- 独立观测：runs.json 账本失败明细 ＋ data/bugs 目录清单 ＋ 重跑命令账本。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs` `test_SC_B8_10_新版TAP字段归属排除预期红灯`。
- 本轮结果：红（解析取不到文件路径 → 归属失效 → 预期红灯被保留并误提 Bug，`ERR_ASSERTION`）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs","method":"test_SC_B8_10_新版TAP字段归属排除预期红灯"}
```

#### 异常流程（输出截断）

##### SC-B8-11 截断点后失败用例仍登记提单

- 对应预期：EXPECT-04 异常流程（解析基于完整输出：截断点之后唯一失败块仍进明细、重跑两轮后自动提 Bug 记录用例名与文件；存储输出仍按 120000 上限截断；保留计数与明细一致）。
- 前置数据：npm 替身返回约 121KB TAP（海量通过用例填充，失败块与汇总行在截断点后）；重跑替身两轮仍失败。
- 真实入口操作：POST /api/cron-tasks 建任务 → 推进到触发分钟 → 运行落账本。
- 明确预期：run.status=failed；明细含 SC-TR-01（excluded=false）；summary 含「保留 1 条失败用例」；恰 1 条 Bug 含用例名与 orphan-truncated.test.mjs；存储输出长度 ≤ 120000。
- 独立观测：runs.json 账本 ＋ Bug README ＋ 重跑命令账本 ＋ 存储输出长度。
- 实际文件/方法：同文件 `test_SC_B8_11_截断点后失败用例仍登记提单`。
- 本轮结果：红（截断文本上解析漏计该失败 → 运行被误判「经排除后无保留失败」，`ERR_ASSERTION`）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs","method":"test_SC_B8_11_截断点后失败用例仍登记提单"}
```

**2026-12-03 交回分析裁决轮（run-20261203-084230-c33f）**：开发接续实跑发现两组问题并逐条裁决如下。开发侧已完成：根因 5 截断修复（解析与汇总计数基于完整输出，存储仍按 120000 上限）——SC-B8-11 实测转绿；根因 4 经核实解析器已兼容 `location:` 单行与 `at:` 旧格式（归属第一路按文件名单号即可命中）；根因 1（长标题）与根因 3（检视夹具）在 dev 最新已转绿（batch-agent 12/12、test-change-details 6/6 实测）。

| 用例 | 裁决 | 修订动作 | 修订后结果 |
| --- | --- | --- | --- |
| SC-B8-10（cron-failure-attribution） | **用例与已确认口径矛盾**：SC-CR-12（REQ-20261030-001，已确认）断言「失败用例全是预期红灯时算通过」（status='ok'、徽标通过、已排除汇总），本例同场景断言 status='failed'，实现无法同时满足。裁决沿用已确认的 SC-CR-12 口径 | 断言 status 'failed' → 'ok'（场景与归属断言不动），并补一条 `only.file` 含 req-20261201-101.test.mjs 的文件路径断言（本例新行为：新版字段解析出文件）；预期注释同步写明裁决依据 | 绿（同文件 2/2） |
| SC-01（analysis-test-result-req-20261124-007） | **用例落后于已确认语义**：REQ-20261125-004 SPEC-05（已确认）规定领取时已有的引用块原文一致则不重复执行；本例第二轮预期把甲也重跑（[甲，乙]），与现行语义冲突。裁决对齐现行语义 | 第二轮执行预期 [甲，乙] → [乙]（断言文字改为「每轮只执行该轮新登记的用例名称（领取时已有登记不重复执行）」）；基本信息摘要「已执行 2 条/预期红灯 2 条」→「1 条/1 条」（最新一轮实际执行数） | 绿（同文件 4/4） |

同轮回归实测：`cron-run-failure-req-20261030-001` 10/10 绿、`cron-mutation-req-20261127-001` 10/10 绿、`batch-agent` 12/12 绿、`test-change-details` 6/6 绿；改动文件 eslint 0 错误 0 警告。本轮修订均为对齐已确认语义，断言强度不减（SC-B8-10 反增文件路径断言）。
