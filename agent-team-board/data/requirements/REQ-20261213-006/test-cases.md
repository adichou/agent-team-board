# 测试用例 — REQ-20261213-006 定时任务中增加行覆盖率的统计，统计和对比逻辑和分支覆盖率的一样

## 用例统计

- 总数：4 个可执行用例（全部为本单新行为的红灯用例；护栏断言并入各用例，不单独登记）。
- 规格维度与用例：
  - SPEC-01 行覆盖率采集与落账：SC-01（方法 `testCronLineCoverageCollected`）。
  - SPEC-02 摘要追加行覆盖率说明：SC-02（方法 `testCronLineCoverageCollected`，与 SC-01 共用一次运行，统计只计一次）。
  - SPEC-03 行覆盖率基准比较与下降告警：SC-03（方法 `testCronLineCoverageDropAlert`）、SC-04（方法 `testCronLineCoverageNoDrop`）。
  - SPEC-04 界面显示行覆盖率行：SC-05（方法 `testCronLineCoverageCollected` 与 `testCronLineCoverageDropAlert`，前者看摘要卡说明态、后者看告警态与历史展开）。
  - SPEC-05 页面说明文字随行为更新：SC-06（方法 `testCronPanelHelpMentionsLineCoverage`）。
- 涉及文件与方法：
  - `scripts/tests/ui/tasks/cron-line-collect-req-20261213-006.test.mjs`：`testCronLineCoverageCollected`（SC-01 / SC-02 / SC-05）、`testCronPanelHelpMentionsLineCoverage`（SC-06）。
  - `scripts/tests/ui/tasks/cron-line-baseline-req-20261213-006.test.mjs`：`testCronLineCoverageDropAlert`（SC-03 / SC-05）、`testCronLineCoverageNoDrop`（SC-04）。
- 入口与分区：UI 分区（`uiTest.startup` 为 `atb serve`，首页 `/`）。用例经 `scripts/tests/lib/lite-board.mjs`（`i_openBoard`）打开看板首页从真实页面触发；npm 用户命令经 litenvi-node `lite-cmd-mgr` 替身返回受控 TAP 输出与退出码（命令边界替身，不替换解析、比较、落账与展示逻辑）；时钟边界经 `node:module` register hook 向 `scripts/lib/cron-tasks.mjs` 注入 lite-timer 遮蔽绑定（虚拟时钟推进触发）；`ATB_CRON_TICK_MS=100` 加速到期检查。账本经内存卷 `runtime/cron/runs.json` 独立观测，界面经「全局」面板「定时测试结果」区与「任务」页签观测。
- 用例影响及变更说明（保留 / 修改 / 新增 / 删除）：
  - 新增 4 个红灯用例（上表 SC-01～SC-06 对应 4 个方法；SC-02、SC-05 与主规格共用方法，统计只计一次）。
  - 修改既有用例——本单规格使账本 coverage 对象增加行覆盖率字段（`line` / `lineBaseline` / `lineAlert`）、页面定稿文案变化，受影响的既有整体断言与定稿文字随迁（修订依据与动作见下表；在本单实现落地前这些修订断言为红灯，实现后应转绿）：

    | 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
    | --- | --- | --- | --- | --- | --- |
    | QA-CV-09 分支覆盖率 0% 与 100% 边界照常记录并可作基准 | `scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs` · `testCronCoverageZeroAndHundredEdges` | 本单 SPEC-01～03：coverage 增加行覆盖率字段 | 第二次运行对 coverage 的整体 deepEqual 需含 `line=100`、`lineBaseline` 同基准运行（line=0）、`lineAlert=false` | 修改：deepEqual 期望随新账本口径补行覆盖率字段（REQ-20261213-006） | `node --test scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs` |
    | QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准 | 同上文件 · `testCronFailedRunRecordsStatsButNotBaseline` | 同上 | 失败轮与第三次运行对 coverage 的整体 deepEqual 同样补行覆盖率字段（line=60/79、lineBaseline 同基准运行、lineAlert=true） | 修改：两处 deepEqual 随新账本口径补行覆盖率字段（REQ-20261213-006） | `node --test scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs` |
    | SC-CRONFOOT-01/02、SC-CRONFOOT2-01/02 底部说明定稿 | `scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs`、`scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` | 本单 SPEC-05：底部说明第三行补行覆盖率口径 | 定稿中文第三行、英文第三行逐字断言随文案更新 | 修改：`f_FOOTER_ZH` / `f_FOOTER_EN` 第三行随 SPEC-05 定稿随迁（BUG-20261212-008 同型随迁口径） | `node --test scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` |
    | SC-CRONFOOT-03/04 空状态提示定稿 | `scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs` · `testCronEmptyHintZhMentionsMutation` / `testCronEmptyHintEnFollowsLanguage` | 同上：空状态提示补行覆盖率口径 | `f_EMPTY_ZH` / `f_EMPTY_EN` 逐字断言随文案更新 | 修改：空状态定稿随 SPEC-05 随迁（REQ-20261213-006） | `node --test scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs` |
  - 保留：REQ-20261203-003 的其余覆盖率 / 耗时用例不受影响——分支覆盖率解析与比较口径不变，摘要的分支覆盖率句文字不变，摘要卡与历史展开的分支覆盖率行类名不变，`.cron-coverage-alert` / `.cron-coverage-note` 定位器在行覆盖率行采用独立类名后仍唯一。

## 场景登记

- SCEN-01 行覆盖率基准按指标独立选取：失败运行与未采集行覆盖率的运行不作行覆盖基准（与分支覆盖率同一规则，按触发时间倒序向前找）；红灯用例 SC-03 以「较近历史成功运行成为新基准」覆盖基准选取语义（对应：SPEC-03 SC-03）。
- SCEN-02 分支与行两个指标的比较互不影响：仅行下降时分支句照常写未下降，仅分支下降时行句照常；红灯用例 SC-03 覆盖「仅行下降」，SC-04 覆盖「两指标均持平均不告警」（对应：SPEC-03 SC-03、SC-04）。

## 未覆盖范围

- UC-01 仅一个指标可解析的极端形态（如手改账本只有 branch 或只有 line、覆盖率报告某列缺失）：真实 node 覆盖率报告的两列恒齐备，本单沿用「有值指标照常、缺值指标不显示」的实现口径，不单独设用例验证。（结论：不处理——真实 node 覆盖率报告的行、分支两列恒齐备，单指标形态仅手改账本或异常报告可能出现，实现口径已在规格写明为有值指标照常、缺值指标不显示，无需专门用例）
- UC-02 未采集相关既有文案不随本单修改：「本次未采集到分支覆盖率」与「项目未配置 test:coverage 脚本，无法采集分支覆盖率」属 REQ-20261203-003 / REQ-20261209-001 既有口径，有两个既有用例逐字断言；如需改写文案另立条目。（结论：不处理——两句属 REQ-20261203-003 与 REQ-20261209-001 的既有口径并被其用例逐字断言，是否改写由那两个条目处理，本单范围只是新增行覆盖率）
- UC-03 函数覆盖率统计：本单只增加行覆盖率；函数覆盖率不在本单范围。（结论：不处理——本单只要求行覆盖率，函数覆盖率没有用户诉求，后续如需可另立条目）

## 具体用例

### SPEC-01 行覆盖率采集与落账

行覆盖率采集与落账：前置环境：全量测试输出末尾带 node 覆盖率报告。操作：全量测试执行完毕。预期结果：定时任务从整卷「all files」行解析出第一个百分比列（行覆盖率），保留两位小数，落进本次运行账本 `coverage.line`（数值）；分支覆盖率的解析与落账口径不变（`coverage.branch` 仍取第二列、保留两位小数）；两个指标各自独立解析，报告缺失或某一列解析不出时按「未采集到」处理该指标、另一指标照常采集；全量测试命令与口径不变。

##### SC-01 首次运行解析并落账行覆盖率

前置数据：npm 替身退出码 0，覆盖率报告 all files 行三列分别为 90.126 / 85.344 / 80.00，项目此前没有任何运行。
真实入口：看板创建定时任务后推进虚拟时钟到触发分钟，运行完成落终态；读内存卷账本 `runtime/cron/runs.json`。
预期：账本 `coverage.line` 为 90.13（第一列 90.126 保留两位）、`coverage.branch` 仍为 85.34（口径不变）、`lineBaseline` 为空、`lineAlert` 为 false。当前红灯原因：代码不解析行覆盖列，账本没有 `coverage.line`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-line-collect-req-20261213-006.test.mjs","method":"testCronLineCoverageCollected"}
```

### SPEC-02 摘要追加行覆盖率说明

摘要追加行覆盖率说明：本次运行采集到行覆盖率时，运行摘要的覆盖率部分在分支覆盖率句之后、用「、」连接追加行覆盖率句，句式与分支覆盖率一致——无基准为「行覆盖率 ◇%（暂无比较基准）」、未下降为「行覆盖率 ◇%（基准 ◇%，未下降）」、下降为「行覆盖率 ◇%（较基准 ◇% 下降 ◇%，告警）」；未采集到覆盖率报告时摘要保持「本次未采集到分支覆盖率」不变（口径见未覆盖范围 UC-02）。

##### SC-02 摘要在分支覆盖率句后追加行覆盖率句

前置数据：与 SC-01 同一次运行（三列 90.126 / 85.344 / 80.00，无历史基准）。
真实入口：读同一轮运行账本的 `summary` 字段。
预期：摘要含「行覆盖率 90.13%（暂无比较基准）」且含保持不变的「分支覆盖率 85.34%（暂无比较基准）」。当前红灯原因：摘要没有行覆盖率句。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-line-collect-req-20261213-006.test.mjs","method":"testCronLineCoverageCollected"}
```

### SPEC-03 行覆盖率基准比较与下降告警

行覆盖率基准比较与下降告警：比较规则与分支覆盖率一致，并按指标各自独立执行——行覆盖率的基准取「最近一次成功（status 为 ok）且采集到行覆盖率」的运行（失败运行、未采集行覆盖率的运行都跳过，按触发时间倒序向前找）；本次行覆盖率严格低于基准（保留两位比较）判下降：账本 `coverage.lineBaseline` 记 `{ runId, line }`、`coverage.lineAlert` 为 true，摘要写「较基准 ◇% 下降 ◇%，告警」，界面行覆盖率行以告警样式显示本次值、基准值与下降幅度；未低于时 `lineBaseline` 照记基准、`lineAlert` 为 false，摘要写「基准 ◇%，未下降」。相等不算下降。分支与行两个指标的比较互不影响——仅行下降时分支句照常写未下降，仅分支下降时行句照常写未下降。

##### SC-03 行覆盖率低于基准时告警且与分支结论互不影响

前置数据：两条历史 ok 运行——较近一条 coverage 为 分支 76 / 行 70（相对更早一条均为下降告警态），更早一条为 分支 80 / 行 75；本次运行行覆盖列 65.00、分支列 80.00。
真实入口：推进虚拟时钟完成本次运行，读账本与「定时测试结果」摘要卡、历史展开。
预期：行覆盖基准取较近一条（行 70），65 < 70 判下降——`lineBaseline` 为 `{ runId: 'cr-lc-mid', line: 70 }`、`lineAlert` 为 true、摘要含「行覆盖率 65.00%（较基准 70.00% 下降 5.00%，告警）」；分支 80 不低于其基准 76，`alert` 为 false、分支句写「基准 76.00%，未下降」；历史展开较近一条按其账本快照渲染「行覆盖率 70.00%，较基准 75.00% 下降 5.00%，告警」。当前红灯原因：无行覆盖基准比较与告警，账本无 `lineBaseline` / `lineAlert`，摘要与界面无行覆盖告警。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-line-baseline-req-20261213-006.test.mjs","method":"testCronLineCoverageDropAlert"}
```

##### SC-04 行覆盖率与基准持平不算下降

前置数据：一条历史 ok 运行 coverage 为 分支 80 / 行 75；本次运行行覆盖列 75.00、分支列 80.00。
真实入口：推进虚拟时钟完成本次运行，读账本与「定时测试结果」摘要卡。
预期：相等不算下降——`lineBaseline` 照记 `{ runId: 'cr-lc-base', line: 75 }`、`lineAlert` 为 false，摘要含「行覆盖率 75.00%（基准 75.00%，未下降）」；界面只有说明行没有告警行。当前红灯原因：无行覆盖基准记录（SC-03 同源缺口）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-line-baseline-req-20261213-006.test.mjs","method":"testCronLineCoverageNoDrop"}
```

### SPEC-04 界面显示行覆盖率行

界面显示行覆盖率行：「定时测试结果」区最近一次运行摘要卡与历史运行展开，在分支覆盖率行之后显示行覆盖率行——说明行（无基准 / 未下降）用样式类 `.cron-coverage-line-note`、文字与摘要行覆盖率句一致；下降告警行用样式类 `.cron-coverage-line-alert`、沿用分支覆盖率告警行的句式「行覆盖率 ◇%，较基准 ◇% 下降 ◇%，告警」（两类的样式分别与分支覆盖率的 `.cron-coverage-note` / `.cron-coverage-alert` 一致）；行覆盖率未采集到时不显示行覆盖行；失败运行照常按本次采集结果展示；历史展开按该轮运行自身的账本字段渲染。行覆盖率行的界面词条中英文同步（词条键随中文原文变化）。

##### SC-05 摘要卡与历史展开显示行覆盖率行

前置数据：SC-01（说明态：行覆盖率 90.13% 暂无基准）与 SC-03（告警态：行覆盖率 65% 低于基准 70%，另有带行覆盖告警快照的历史运行）两个场景。
真实入口：打开「全局」面板「定时测试结果」区，读摘要卡与历史运行展开。
预期：摘要卡在分支覆盖率行之后显示 `.cron-coverage-line-note`（含「行覆盖率 90.13%（暂无比较基准）」）或 `.cron-coverage-line-alert`（含「行覆盖率 65.00%」「较基准 70.00% 下降 5.00%」）；分支行类名保持 `.cron-coverage-note` / `.cron-coverage-alert` 不变；历史展开按账本快照渲染行覆盖告警行。当前红灯原因：界面没有行覆盖率行（两类类名均不存在）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-line-collect-req-20261213-006.test.mjs","method":"testCronLineCoverageCollected"}
```

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-line-baseline-req-20261213-006.test.mjs","method":"testCronLineCoverageDropAlert"}
```

### SPEC-05 页面说明文字随行为更新

页面说明文字随行为更新：定时任务面板底部说明第三行与空状态提示改为「同时统计分支覆盖率、行覆盖率与用例执行耗时，任一覆盖率下降就告警」的口径，其余行不动；中英文同步更新（词条键随中文原文变化）。定稿中文——底部说明第三行：「全量测试同时统计分支覆盖率、行覆盖率与用例执行耗时：分支覆盖率与行覆盖率各自和本项目最近一次成功且采集到该指标的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。」；空状态提示：「定时任务按 cron 表达式（分 时 日 月 周）到点自动在服务端跑一遍 npm test（先 lint 再全部测试文件），同时统计分支覆盖率、行覆盖率与用例执行耗时，任一覆盖率下降或有用例超过 2 秒就告警。结果在顶栏「全局」面板的「定时测试结果」区查看。点「新建定时任务」创建第一条。」。定稿英文——底部说明第三行：「The full run also tracks branch coverage, line coverage and per-case durations: branch coverage and line coverage are each compared with the most recent successful full run of the same project that collected that metric, and an alert is raised when either drops; a case that takes longer than its limit also raises an alert — the limit is 2 seconds for cases without a registered exception, and cases with a registered exception (register on the slow-case alert block) are judged by the registered limit; when there is no comparable baseline or this run collected no coverage, the panel says so plainly and it is not treated as a problem.」；空状态提示：「Scheduled tasks run npm test (lint first, then all test files) automatically on the server at the cron schedule (minute hour day month weekday), and also track branch coverage, line coverage and per-case durations, alerting when either coverage drops or a case takes over 2 seconds. Results appear under "Scheduled test results" in the Global panel. Click "New scheduled task" to create the first one.」。

##### SC-06 任务页说明文字写明行覆盖率统计

前置数据：无定时任务（空状态）、不触发任何运行。
真实入口：顶栏「任务」→「定时任务」页签，读空状态提示段与面板底部说明段。
预期：两段文字都写明「行覆盖率」统计口径（定稿逐字比对由 cron-footer 两个既有用例文件随迁断言，中英文以那两个文件为定稿核对）。当前红灯原因：两段说明文字仍只写分支覆盖率，没有行覆盖率。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-line-collect-req-20261213-006.test.mjs","method":"testCronPanelHelpMentionsLineCoverage"}
```
