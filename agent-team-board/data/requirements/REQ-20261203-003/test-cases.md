# 测试用例 — REQ-20261203-003 定时任务去掉变异测试部分，全量测试加上分支覆盖率统计和用例执行耗时统计

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 规格全文见同目录 README.md「规格」节（SPEC-01～SPEC-07），本文件按同一编号逐项映射。

## 用例统计

- 总数：登记 25 条（开发轮 18 条：本单新行为 16 条 + 受影响修订 2 条；AI 测试（QA）轮补充 7 条），全部为浏览器黑盒用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 命令/时钟替身控制）。
- 编号说明：用例说明块标题按全仓统一形态「SC-数字」编号（上报规格映射核验要求，REQ-20260916-008）；各块标题括注原登记用例名，用例文件内的 test 名与原登记名一致、未改动。
- 规格维度分布：
  - SPEC-01 新运行不再执行变异测试：2 条（SC-01、SC-02 账本级不可变校验；原 SC-MU-01 / SC-MU-03）。
  - SPEC-02 历史变异记录只读保留：1 条（SC-03，关联 SPEC-01；原 SC-MU-02）。
  - SPEC-03 覆盖率采集与展示：4 条（SC-04 首跑兼验 SPEC-05b 暂无基准、SC-07 两位小数舍入；QA 补充 SC-19 取分支列、SC-20 0% 与 100% 边界）。
  - SPEC-04 基准比较与下降告警：6 条（SC-05 下降告警、SC-08 持平不告警、SC-09 基准选取跳过不可比运行、SC-06 高于基准不告警；QA 补充 SC-21 基准按两位小数比较、SC-22 真实失败运行照常记录但不作基准）。
  - SPEC-05 未采集到覆盖率：1 条（SC-10；SPEC-05a lint 失败分支另由 SC-16 兼验）。
  - SPEC-06 用例耗时告警：8 条（SC-11 超 2 秒告警、SC-12 不超时不告警、SC-13 恰好 2000ms 边界、SC-14 失败重跑仍按首轮统计、SC-15 not ok 用例耗时也计入、SC-16 lint 失败不采集；QA 补充 SC-23 嵌套用例耗时、SC-24 刚超 2 秒与多条告警逐条展示）。
  - SPEC-07 页面说明文字：2 条（SC-17 中文定稿、SC-18 英文同步；另 SC-CRONFOOT-01～04 同步修订但不重复登记）。
- 涉及文件与方法：`scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs`（16 条）、`scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs`（QA 轮 7 条：SC-19～SC-25）、`scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs`（2 条登记）；页脚文案同步修订另涉及 `scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs`。
- 运行命令：`node --test scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs`；QA 轮：`node --test scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs`；lint：对两个文件分别 `npx eslint <文件>`。
- QA 轮状态（2026-12-06 AI 测试）：新增 7 条，6 绿 1 红——SC-23（嵌套在套件里的用例超 2 秒未被统计）红灯，是找到的问题；同日第 3 轮开发修复（`f_parseCaseDurations` 支持缩进嵌套用例行）后复跑 7 条全绿。
- 开发轮状态：18 条登记用例全部通过（2026-12-05 开发轮实测：主文件 16 条与页脚文件 2 条 `node --test` 均退出码 0）。红灯历史：首轮开发前 9 条登记用例全部红灯（无 coverage/slowCases 字段、摘要无覆盖率与耗时告警、新运行仍带变异测试记录）；头脑风暴新增 7 条中 SC-15（原 SC-DU-05）在首轮实现后仍红灯——暴露 `f_parseCaseDurations` 只匹配 ok 行、not ok 用例耗时被漏的缺口，本轮修复后转绿，其余各轮红灯均为有效业务红灯，无占位用例。
- 测试环境装配说明：账本历史运行经 `runtime/cron/runs.json` 种子文件预置；npm 用户命令经 lite-cmd-mgr 替身返回受控 TAP（含 `duration_ms` 与覆盖率报告段）；不 Mock 任何自研业务函数。

## 用例影响（既有用例修订与淘汰）

本轮规格取消「定时任务执行变异测试」，影响领取时已存在的变异测试用例与相关口径用例，处置如下：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-TR-01 输出截断且有失败用例时如实报告测试失败 | cron-truncated-output-bug-20261201-003.test.mjs / testTruncatedOutputWithFailures | SPEC-01：不再执行变异测试 | 原断言「摘要含变异测试、账本有 mutation 记录」失效 | 修改：改为断言摘要不含「变异测试」、账本无 mutation 字段（BUG-20261201-003 其余断言保留，行为未变） | `node --test scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs` |
| SC-CRONFOOT-01/02 底部说明、SC-CRONFOOT-03/04 空状态提示 | cron-footer-bug-20261130-001.test.mjs / testCronFooterZhListsTwoSteps 等 4 个方法 | SPEC-07：文案去变异测试、改讲覆盖率与耗时统计 | 定稿中英文逐字比对文本整体更新 | 修改：定稿常量更新为 SPEC-07 新文案（不登记红灯，行为由 SC-17/SC-18 登记） | `node --test scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs` |
| SC-CRONFOOT2-01/02 底部说明分五行（中/英），本单登记为 SC-17/SC-18 | cron-footer-bug-20261201-004.test.mjs / testCronFooterZhFiveLinesWithTask、testCronFooterEnFiveLinesFollowsLanguage | SPEC-07 | 定稿五行文案更新；断言改为覆盖第三行覆盖率耗时口径、第五行只读保留说明 | 修改并登记为本单红灯用例（实现前界面仍为旧文案，红灯有效） | `node --test scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` |
| cron-mutation-* 与 cron-migration-bug-20261202-010 共 26 个文件（约 98 条用例） | scripts/tests/ui/tasks/ 下对应 .test.mjs | SPEC-01/SPEC-02：变异测试启动入口被移除，逐用例核验、跑绿提 Bug、纯搬迁识别、窗口核查等行为整体取消 | 这些用例全部通过「到点触发 → 全量通过后进入变异阶段」驱动，其断言的行为被本单取消 | 删除：规格证明行为已取消（人工作答 q1）；历史记录只读保留由本单 SC-03 替代验证；git 历史仍可回查原用例 | 删除后无需执行 |
| SC-TR-02 / SC-TR-03 等其余 cron-* 既有用例 | cron-run-*、cron-dispatch-history 等 | 无行为变化（全量命令保持 `npm test`、提 Bug 与重跑口径不变） | 摘要新增覆盖率/耗时后缀不命中这些用例的断言 | 保留不动 | 全量 `npm test` 时随套件执行 |

## 具体用例

### SPEC-01 新运行不再执行变异测试

规格全文（与 README 逐字一致）：**SPEC-01 新运行不再执行变异测试**：前置环境：同上。操作：定时测试到点触发，全量测试（含失败重跑）执行完毕。预期结果：运行结束后不再启动变异测试阶段——不创建基线工作区、不生成新的 `mutation` 结果与逐用例记录；运行账本里本次运行没有 `mutation` 字段（视图返回 null），运行摘要不含「变异测试」字样；运行成败只由全量阶段（lint、失败用例重跑、预期红灯排除）决定。历史运行已有的 `mutation` 记录照常留在账本里，不被改写、不追加新结论。

#### 正常流程

##### SC-01 全量通过后不再有变异测试记录（原用例名 SC-MU-01）

- 对应规格：SPEC-01。
- 前置数据：一条启用任务；无历史运行。
- 操作：定时到点触发，npm 替身返回全量通过的 TAP（无覆盖率段）。
- 预期：运行账本无 `mutation` 字段（视图为 null）；运行摘要不含「变异测试」；界面最近一次摘要卡无变异测试内容；运行成败只由全量阶段决定。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronNoMutationNewRuns"
}
```

- 预期红灯：当前代码仍执行变异测试阶段，摘要追加「变异测试」行、账本带 mutation 字段。

#### 补充流程（QA 头脑风暴）

##### SC-02 历史 mutation 账本字段不被改写（原用例名 SC-MU-03）

- 对应规格：SPEC-01（头脑风暴：「历史运行已有的 mutation 记录不被改写、不追加新结论」的账本级校验；SC-03 只验了界面）。
- 前置数据：账本种子一条含完整 `mutation` 字段的历史运行；npm 替身返回通过 TAP。
- 操作：触发新运行并等待终态 ok，再读账本核对历史运行字段。
- 预期：历史运行 `mutation` 字段与种子内容深等（基线、逐用例结论、results 条数均不变），不被改写、不追加新结论。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronMutationLedgerUntouched"
}
```

### SPEC-02 历史变异记录只读保留

规格全文（与 README 逐字一致）：**SPEC-02 历史变异记录只读保留**：前置环境：账本里存在带 `mutation` 字段的历史运行（本轮需求合入前生成）。操作：打开「全局」面板「定时测试结果」区，查看该历史运行的摘要卡与「查看输出」展开。预期结果：变异测试摘要行、明细（基线、断言成功用例、未真正执行用例、逐用例结论）与用例详情入口照常展示，内容与历史账本一致；只读——不新增、不重算、不据其提 Bug。新运行的卡片与展开不再出现任何变异测试内容。

#### 正常流程

##### SC-03 历史变异明细仍可查看且新运行无变异内容（原用例名 SC-MU-02）

- 对应规格：SPEC-02（关联 SPEC-01）。
- 前置数据：账本种子一条含 `mutation` 字段的历史运行（基线 abc1234def5678、稳定跑绿用例「旧变异用例」）。
- 操作：触发一次新运行（通过、无覆盖率）；打开「全局」面板「定时测试结果」区，展开历史运行「查看输出」。
- 预期：历史运行的展开里仍显示变异明细（基线、用例结论），内容与账本一致、只读；新运行无 mutation 记录、摘要不含「变异测试」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronMutationHistoryReadOnly"
}
```

- 预期红灯：当前代码对新运行仍执行变异测试并在摘要追加变异行（SPEC-01 部分）。

### SPEC-03 分支覆盖率采集与展示

规格全文（与 README 逐字一致）：**SPEC-03 分支覆盖率采集与展示**：前置环境：全量测试输出末尾带 node 覆盖率报告（`# start of coverage report` … `# all files | … | 分支% | …`）。操作：全量测试执行完毕。预期结果：定时任务从输出解析出整卷「all files」行的分支覆盖率百分比（保留两位小数），落进本次运行账本 `coverage` 字段（`coverage.branch` 为数值），摘要追加一句「分支覆盖率 ◇%（…）」，界面「定时测试结果」卡片显示该覆盖率。全量测试命令与口径不变（仍是 `npm test`，先 lint 再全部测试文件）；覆盖率的采集来源由项目 `package.json` 的 `test` 脚本自带 `--experimental-test-coverage` 提供（分析阶段已一并修改该脚本，属测试环境装配）。

#### 正常流程

##### SC-04 首次运行采集覆盖率并说明暂无比较基准（原用例名 SC-CV-01）

- 对应规格：SPEC-03、SPEC-05（无基准分支）。
- 前置数据：一条启用任务；无历史运行；npm 替身返回含覆盖率报告（all files 分支 76.25%）的通过 TAP。
- 操作：定时到点触发全量测试。
- 预期：全量命令保持 `npm test` 且只执行一次；账本 `coverage.branch = 76.25`、`baseline = null`、`alert = false`；摘要含「分支覆盖率 76.25%（暂无比较基准）」；界面摘要卡 `.cron-coverage-note` 显示该覆盖率，无 `.cron-coverage-alert`。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronCoverageFirstRunNoBaseline"
}
```

- 预期红灯：当前代码不解析覆盖率，账本无 coverage 字段、摘要无覆盖率内容。


#### 补充流程（QA 头脑风暴）

##### SC-19 覆盖率取 all files 行的分支列而不是行覆盖列（QA 轮新增，原用例名 testCronCoveragePicksBranchColumn）

- 对应规格：SPEC-03（头脑风暴：覆盖率报告列的取值）。
- 前置数据：无历史运行；npm 替身返回通过 TAP，覆盖率报告 all files 行三列各不相同（行 90.12 / 分支 85.34 / 函数 80.00）。
- 操作：定时到点触发全量测试。
- 预期：账本 coverage.branch = 85.34（取分支列，不是行覆盖列或函数覆盖列）；摘要含「分支覆盖率 85.34%（暂无比较基准）」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs",
  "method": "testCronCoveragePicksBranchColumn"
}
```
- 说明：既有用例的覆盖率报告三列写同一个值，无法区分取的是哪一列；本条补上取列校验。

### SPEC-04 覆盖率基准比较与下降告警

规格全文（与 README 逐字一致）：**SPEC-04 覆盖率基准比较与下降告警**：前置环境：本次运行采集到分支覆盖率，且同一项目账本里存在早于本次的成功（status 为 ok）且采集到覆盖率的运行。操作：本次运行结束后比较。预期结果：基准取「最近一次成功且采集到覆盖率」的运行（失败运行、未采集到覆盖率的运行都跳过，按运行时间倒序向前找）；本次分支覆盖率严格低于基准（保留两位比较）时判为下降：摘要写「较基准 ◇% 下降 ◇%，告警」，界面卡片以告警样式（`.cron-coverage-alert`）显示本次值、基准值与下降幅度；未低于基准时摘要写「基准 ◇%，未下降」，不显示告警。相等不算下降。

#### 正常流程

##### SC-05 覆盖率低于基准时告警（原用例名 SC-CV-02）

- 对应规格：SPEC-04。
- 前置数据：账本种子一条 ok 且 `coverage.branch = 80` 的历史运行；本次覆盖率 75.50%。
- 操作：触发新运行。
- 预期：账本 `coverage = { branch: 75.5, baseline: { runId: 'cr-seed-a', branch: 80 }, alert: true }`；摘要含「分支覆盖率 75.50%（较基准 80.00% 下降 4.50%，告警）」；界面 `.cron-coverage-alert` 可见且含 75.50%、80.00% 与「告警」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronCoverageDropAlert"
}
```

#### 补充流程（QA 头脑风暴）

##### SC-06 覆盖率高于基准时不算下降（原用例名 SC-CV-06）

- 对应规格：SPEC-04（头脑风暴：上升分支，未低于基准即不告警）。
- 前置数据：账本种子一条 ok 且 `coverage.branch = 70` 的历史运行；本次覆盖率 88.00%。
- 操作：触发新运行。
- 预期：账本 `alert = false`、`baseline = { runId: 'cr-seed-c', branch: 70 }`；摘要含「分支覆盖率 88.00%（基准 70.00%，未下降）」；界面无 `.cron-coverage-alert`。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronCoverageRiseNoAlert"
}
```

##### SC-07 覆盖率百分比保留两位小数落账（原用例名 SC-CV-07）

- 对应规格：SPEC-03（头脑风暴：小数位舍入边界，报告给出三位小数 76.246）。
- 前置数据：无历史运行；npm 替身返回覆盖率段分支列 76.246 的通过 TAP。
- 预期：账本 `coverage.branch = 76.25`（保留两位）；摘要含「分支覆盖率 76.25%（暂无比较基准）」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronCoverageRoundsTwoDecimals"
}
```

##### SC-08 覆盖率与基准持平不算下降（原用例名 SC-CV-03）

- 对应规格：SPEC-04（相等不算下降）。
- 前置数据：历史 ok 运行 `coverage.branch = 70`；本次覆盖率 70.00%。
- 预期：摘要含「分支覆盖率 70.00%（基准 70.00%，未下降）」，`alert = false`，界面无告警。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronCoverageEqualNoAlert"
}
```

#### 异常流程

##### SC-09 基准选取跳过失败运行与无覆盖率运行（原用例名 SC-CV-04）

- 对应规格：SPEC-04（基准选取，人工作答 q2）。
- 前置数据：历史三条（新 → 旧）：ok 无覆盖率、failed 有覆盖率 60、ok 有覆盖率 82.40；本次覆盖率 81.90%。
- 预期：基准取 82.40 那条（`baseline = { runId: 'cr-seed-old', branch: 82.4 }`）；摘要含「较基准 82.40% 下降 0.50%，告警」；界面告警显示基准 82.40%。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronCoverageBaselineSelection"
}
```


#### 补充流程（QA 头脑风暴）

##### SC-20 分支覆盖率 0% 与 100% 边界照常记录并可作基准（QA 轮新增，原用例名 testCronCoverageZeroAndHundredEdges）

- 对应规格：SPEC-03 / SPEC-04 / SPEC-05（头脑风暴：最小值与最大值边界）。
- 前置数据：无历史运行；npm 替身第一次返回覆盖率 0.00、第二次 100.00 的通过 TAP。
- 操作：连续两次到点触发。
- 预期：第一次 coverage.branch = 0（0% 是有效数值，不能当成未采集），摘要含「分支覆盖率 0.00%（暂无比较基准）」；第二次以第一次为基准，账本为 { branch: 100, baseline: { runId: 第一次, branch: 0 }, alert: false }，摘要含「分支覆盖率 100.00%（基准 0.00%，未下降）」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs",
  "method": "testCronCoverageZeroAndHundredEdges"
}
```

#### 补充流程（QA 头脑风暴）

##### SC-21 基准带多余小数位时按两位小数比较不算下降（QA 轮新增，原用例名 testCronCoverageBaselineRoundedCompare）

- 对应规格：SPEC-04（头脑风暴：保留两位比较）。
- 前置数据：账本种子一条 ok 运行，coverage.branch = 80.004；npm 替身返回覆盖率 80.00 的通过 TAP。
- 操作：触发新运行。
- 预期：基准按两位小数即 80.00，与本次持平：alert = false；摘要含「分支覆盖率 80.00%（基准 80.00%，未下降）」；界面无 .cron-coverage-alert。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs",
  "method": "testCronCoverageBaselineRoundedCompare"
}
```

#### 补充流程（QA 头脑风暴）

##### SC-22 失败运行照常记录展示覆盖率与耗时但不作基准（QA 轮新增，原用例名 testCronFailedRunRecordsStatsButNotBaseline）

- 对应规格：SPEC-04 / SPEC-06 / 界面设计「失败态下覆盖率与耗时照常按本次采集结果展示」。
- 前置数据：无历史运行；npm 替身依次返回三种输出：①通过、覆盖率 80.00；②退出码 1、一条 ok 慢用例（2600ms）与一条 not ok 用例、覆盖率 60.00；③通过、覆盖率 79.00。node 重跑替身恒返回该用例仍失败。
- 操作：连续三次到点触发；第二次落失败终态后打开「全局」面板「定时测试结果」区。
- 预期：第二次运行 status = failed，账本 coverage = { branch: 60, baseline: { runId: 第一次, branch: 80 }, alert: true }、slowCases = [{ name: 'QA-OK-07 失败轮里的慢用例', durationMs: 2600 }]；摘要含「分支覆盖率 60.00%（较基准 80.00% 下降 20.00%，告警）」与「用例耗时告警：1 条用例超过 2 秒」；界面摘要卡显示 .cron-coverage-alert（60.00% / 80.00%）与 .cron-slow-cases-alert。第三次运行基准取第一次（80.00）而不是失败的第二次，摘要含「较基准 80.00% 下降 1.00%，告警」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs",
  "method": "testCronFailedRunRecordsStatsButNotBaseline"
}
```

### SPEC-05 无覆盖率或无基准时的说明

规格全文（与 README 逐字一致）：**SPEC-05 无覆盖率或无基准时的说明**：前置环境（a）：输出没有可解析的覆盖率报告（如项目未开覆盖率采集）。预期结果：本次运行 `coverage` 记为空，摘要追加「本次未采集到分支覆盖率」，不告警；该运行此后也不作为其他运行的比较基准。前置环境（b）：本次采集到覆盖率，但项目里没有任何可比基准（首跑，或历史成功运行都没有覆盖率）。预期结果：摘要写「分支覆盖率 ◇%（暂无比较基准）」，正常记录 `coverage.branch`（可作后续基准），不告警。

#### 异常流程

##### SC-10 未采集到覆盖率时如实说明（原用例名 SC-CV-05）

- 对应规格：SPEC-05（未采集分支）。
- 前置数据：一条启用任务；npm 替身返回不含覆盖率报告的通过 TAP。
- 预期：账本 `coverage` 为空；摘要含「本次未采集到分支覆盖率」且不含「告警」；界面无 `.cron-coverage-alert`。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronCoverageNotCollected"
}
```

- 说明：SPEC-05「暂无比较基准」分支由 SC-04 兼验，不重复登记。

### SPEC-06 用例执行耗时统计与超时告警

规格全文（与 README 逐字一致）：**SPEC-06 用例执行耗时统计与超时告警**：前置环境：全量测试实际执行（测试已运行，首轮输出含用例 TAP 结果块，块内有 `duration_ms`）。操作：解析每条用例的执行毫秒数。预期结果：有任一用例严格大于 2000ms 时判为超时告警：运行账本 `slowCases` 列出 `{ name, durationMs }`，摘要追加「用例耗时告警：N 条用例超过 2 秒：…」，界面卡片以告警样式（`.cron-slow-cases-alert`）逐条列出用例名与耗时；全部不超过 2 秒时 `slowCases` 为空、无告警。耗时统计照常判定，不因全量有失败用例而跳过（按首轮全量输出统计，重跑轮次不重复计）；测试未运行（lint 失败等）时不统计、不告警。

#### 正常流程

##### SC-11 用例超过 2 秒时告警（原用例名 SC-DU-01）

- 对应规格：SPEC-06。
- 前置数据：npm 替身返回两条用例的通过 TAP（duration_ms 2450.5 与 300.5），含覆盖率段。
- 预期：账本 `slowCases = [{ name: 'SC-OK-06 慢用例', durationMs: 2450.5 }]`；摘要含「用例耗时告警：1 条用例超过 2 秒」并点名用例与耗时；界面 `.cron-slow-cases-alert` 列出用例名与 2450.5ms。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronSlowCaseAlert"
}
```

##### SC-12 用例均不超 2 秒时不告警（原用例名 SC-DU-02）

- 对应规格：SPEC-06（不超时分支）。
- 前置数据：两条用例 duration_ms 1999 与 30，无覆盖率段。
- 预期：`slowCases` 为空；摘要不含「用例耗时告警」；界面无 `.cron-slow-cases-alert`。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronSlowCaseNone"
}
```

#### 补充流程（QA 头脑风暴）

##### SC-13 恰好 2000ms 不算超时（原用例名 SC-DU-03）

- 对应规格：SPEC-06（头脑风暴：严格大于 2000ms 的边界值，2000 恰好不告警）。
- 前置数据：两条用例 duration_ms 2000 与 50。
- 预期：`slowCases` 为空；摘要不含「用例耗时告警」；界面无 `.cron-slow-cases-alert`。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronSlowCaseExactBoundary"
}
```

##### SC-14 失败重跑通过后仍按首轮统计耗时（原用例名 SC-DU-04）

- 对应规格：SPEC-06（头脑风暴：首轮有失败用例、失败用例经重跑通过后终态 ok；重跑轮次不重复计）。
- 前置数据：npm 替身退出码 1，首轮 TAP 含一条 ok 慢用例（2600ms）与一条 not ok 用例（无耗时）；node 重跑替身返回该失败用例通过。
- 预期：运行终态 ok 且摘要含「经重跑与预期红灯排除后无保留失败」；`slowCases` 仍按首轮输出统计为 `[{ name: 'SC-OK-16 首轮慢用例', durationMs: 2600 }]`；摘要含「用例耗时告警：1 条用例超过 2 秒」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronSlowCaseWithRerunPass"
}
```

##### SC-15 失败用例自身超时也应计入耗时告警（原用例名 SC-DU-05）

- 对应规格：SPEC-06（头脑风暴：not ok 用例同样「有任一用例严格大于 2000ms」；按规格每条用例都统计）。
- 前置数据：npm 替身退出码 1，首轮 TAP 的 not ok 块带 duration_ms 3000；node 重跑替身返回该用例通过。
- 预期：运行终态 ok 后 `slowCases` 含 `[{ name: 'SC-OK-19 失败且慢的用例', durationMs: 3000 }]`；摘要含「用例耗时告警：1 条用例超过 2 秒」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronSlowCaseIncludesFailingCase"
}
```

- 预期红灯（发现的问题）：实现 `f_parseCaseDurations` 只匹配 `ok` 行，not ok 用例的耗时被漏掉——红灯即如实记录。

##### SC-16 lint 失败测试未运行时不采集覆盖率与耗时（原用例名 SC-DU-06）

- 对应规格：SPEC-05a / SPEC-06（头脑风暴：测试未运行时不统计、不告警）。
- 前置数据：npm 替身退出码 1，stdout 仅 lint 报错文本（无 TAP 汇总、无用例行）。
- 预期：运行按 lint 失败落账（failed）；账本无 `coverage` / `slowCases` 字段；摘要含「lint 失败，测试未运行」且不含「分支覆盖率」「用例耗时告警」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs",
  "method": "testCronNoStatsWhenLintFailed"
}
```


#### 补充流程（QA 头脑风暴）

##### SC-23 嵌套在套件里的用例超 2 秒同样告警（QA 轮新增，原用例名 testCronNestedCaseDurationCounted）

- 对应规格：SPEC-06（头脑风暴：缩进的嵌套用例行是否被统计）。
- 前置数据：npm 替身返回通过 TAP：node --test 对嵌套子测试的 TAP 输出带缩进（「    ok 1 - QA-OK-10 套件内慢用例」，duration_ms 3000），套件自身 3020.5ms，另有嵌套快用例与顶层用例。
- 操作：定时到点触发全量测试。
- 预期：按规格「解析每条用例的执行毫秒数」「有任一用例严格大于 2000ms 时判为超时告警」：slowCases 应含 { name: 'QA-OK-10 套件内慢用例', durationMs: 3000 }，摘要点名该用例。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs",
  "method": "testCronNestedCaseDurationCounted"
}
```
- 红灯（QA 轮找到的问题，2026-12-06 实测）：slowCases 只有套件自身一条，嵌套用例被漏——实现 scripts/lib/cron-tasks.mjs 的 f_parseCaseDurations 用 ^(?:not )?ok 匹配行首，带缩进的嵌套用例行匹配不到。归因：本条目第 1 轮实现引入（见 design.md「引入来源（源单）」）。2026-12-06 第 3 轮开发已修复（解析支持缩进用例行，YAML 面按缩进精确对位），本用例转绿。

#### 补充流程（QA 头脑风暴）

##### SC-24 刚超过 2 秒与多条超时用例逐条告警（QA 轮新增，原用例名 testCronSlowCaseJustOverAndMultiple）

- 对应规格：SPEC-06 / 界面设计（头脑风暴：刚超过边界与多条告警的计数与逐条展示）。
- 前置数据：无历史运行；npm 替身返回通过 TAP（无覆盖率），用例耗时 2000.5ms、40ms、5000ms。
- 操作：连续两次到点触发（第二次只为把第一次推进历史列表）；打开「定时测试结果」区，展开第一次运行的「查看输出」。
- 预期：第一次运行 slowCases 按输出顺序为 [{ name: 'QA-OK-12 刚超边界用例', durationMs: 2000.5 }, { name: 'QA-OK-14 很慢用例', durationMs: 5000 }]；摘要含「用例耗时告警：2 条用例超过 2 秒」并逐条点名（「QA-OK-12 刚超边界用例 · 2000.5ms」「QA-OK-14 很慢用例 · 5000ms」）；摘要卡耗时告警首行为「用例耗时告警：2 条用例超过 2 秒」；历史展开的 .cron-slow-cases-alert 里 .cron-slow-case 恰两行，逐行文字与上述一致。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs",
  "method": "testCronSlowCaseJustOverAndMultiple"
}
```

#### 补充流程（QA 头脑风暴）

##### SC-25 历史运行展开里展示覆盖率行与耗时告警块（QA 轮新增，原用例名 testCronHistoryDetailShowsStats）

- 对应规格：界面设计（头脑风暴：历史展开里的覆盖率行与耗时告警块）。
- 前置数据：账本种子三条历史运行（新 → 旧）：普通运行、带覆盖率告警（75.50，较基准 80.00 下降）与耗时告警（旧慢用例 2450.5ms）的运行、覆盖率 80 的运行；一条启用的定时任务（不触发）。
- 操作：打开「全局」面板「定时测试结果」区，展开告警那条历史运行的「查看输出」。
- 预期：明细里有 .cron-coverage-alert（75.50%、80.00%、下降 4.50%）与 .cron-slow-cases-alert：首行「用例耗时告警：1 条用例超过 2 秒」，.cron-slow-case 一行「旧慢用例 · 2450.5ms」，内容取自该运行自身账本字段。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs",
  "method": "testCronHistoryDetailShowsStats"
}
```

### SPEC-07 页面说明文字随行为更新

规格全文（与 README 逐字一致）：**SPEC-07 页面说明文字随行为更新**：定时任务页签底部说明、空状态提示不再描述「第二步做变异测试 / 跑绿自动提 Bug」，改为说明覆盖率与耗时统计（与 SPEC-03～SPEC-06 一致）并写明历史变异记录只读保留；中英文同步更新（词条键随中文原文变化）。

#### 正常流程

##### SC-17 有任务时底部说明分五行讲清提 Bug 条件（中文定稿；原用例名 SC-CRONFOOT2-01）

- 对应规格：SPEC-07。
- 前置数据：一条启用的定时任务。
- 操作：顶栏「任务」→「定时任务」页签，读面板底部灰色说明段。
- 预期：说明为五行新定稿中文（去变异测试两步；第三行讲覆盖率与耗时统计口径；第四行提 Bug 条件去掉跑绿；第五行写明历史变异记录只读保留），逐字一致。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs",
  "method": "testCronFooterZhFiveLinesWithTask"
}
```

##### SC-18 切换英文后底部说明分五行同步更新（原用例名 SC-CRONFOOT2-02）

- 对应规格：SPEC-07（英文词条同步）。
- 操作：同上后点 #btnLang 切英文。
- 预期：五行新定稿英文逐字一致，不残留中文。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs",
  "method": "testCronFooterEnFiveLinesFollowsLanguage"
}
```

- 说明：空状态提示（SC-CRONFOOT-03/04）与底部说明首版用例（SC-CRONFOOT-01/02）随 SPEC-07 同步修订定稿常量，见「用例影响」表，不重复登记。
