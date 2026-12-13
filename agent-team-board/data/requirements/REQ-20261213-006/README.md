# REQ-20261213-006 定时任务中增加行覆盖率的统计，统计和对比逻辑和分支覆盖率的一样

- 状态：accepted（待人工移入计划）
- 创建：2026-12-13T14:03:52.877Z
- 分析：2026-12-14（批量完善第 1 轮）

## 背景

看板「定时任务」到点后自动执行两段检查（REQ-20261209-001）：先 `npm run lint` 静态检查，再 `npm run test:coverage` 跑带 Node 覆盖率参数的全量测试。REQ-20261203-003 起，每轮运行会从测试输出末尾的 node 覆盖率报告解析整卷「all files」行的分支覆盖率百分比，与本项目最近一次成功且采集到覆盖率的全量测试比较，下降就告警；同一轮还统计用例执行耗时，有用例超过上限也告警。

覆盖率报告的「all files」行除了分支覆盖率（第二列），第一列还给出整卷的行覆盖率。行覆盖率反映「代码有多少行被执行过」，分支覆盖率反映「条件分支有多少走向被走到过」，两个口径互补：一段新增代码如果测试只走到了部分路径，行覆盖率往往先下降，分支覆盖率可能滞后才反映。当前定时任务只采集分支覆盖率，行覆盖率数据源已经存在但没有被采集。

## 痛点

- 全量测试只报告分支覆盖率的倒退。新增代码即使只有部分路径被测试走到，分支覆盖率可能不变，行覆盖率会先下降——这个更早、更直观的信号目前看板上完全看不到。
- 覆盖率倒退要在多轮合入后定位到具体改动很费时。行覆盖率与分支覆盖率如果各自和最近一次可比结果比较、倒退立刻告警，维护者在下一轮定时测试后就能知道本轮改动让哪个口径倒退，不必等人工检视覆盖率报告。

## 规格

以下编号为本单唯一规格编号，`test-cases.md` 按同一编号逐项映射用例。除 SPEC-05 为页面文案调整外，各规格的前置环境均为：项目已配置并启用一条定时任务，看板服务运行中，定时测试到点触发；行覆盖率的采集来源与分支覆盖率相同——项目 `package.json` 的 `test:coverage` 脚本自带 `--experimental-test-coverage`，测试输出末尾的 node 覆盖率报告「all files」行各列依次为 行%、分支%、函数%。

### 正常流程

- **SPEC-01 行覆盖率采集与落账**：前置环境：全量测试输出末尾带 node 覆盖率报告。操作：全量测试执行完毕。预期结果：定时任务从整卷「all files」行解析出第一个百分比列（行覆盖率），保留两位小数，落进本次运行账本 `coverage.line`（数值）；分支覆盖率的解析与落账口径不变（`coverage.branch` 仍取第二列、保留两位小数）；两个指标各自独立解析，报告缺失或某一列解析不出时按「未采集到」处理该指标、另一指标照常采集；全量测试命令与口径不变。
- **SPEC-02 摘要追加行覆盖率说明**：本次运行采集到行覆盖率时，运行摘要的覆盖率部分在分支覆盖率句之后、用「、」连接追加行覆盖率句，句式与分支覆盖率一致——无基准为「行覆盖率 ◇%（暂无比较基准）」、未下降为「行覆盖率 ◇%（基准 ◇%，未下降）」、下降为「行覆盖率 ◇%（较基准 ◇% 下降 ◇%，告警）」；未采集到覆盖率报告时摘要保持「本次未采集到分支覆盖率」不变（口径见未覆盖范围 UC-02）。
- **SPEC-03 行覆盖率基准比较与下降告警**：比较规则与分支覆盖率一致，并按指标各自独立执行——行覆盖率的基准取「最近一次成功（status 为 ok）且采集到行覆盖率」的运行（失败运行、未采集行覆盖率的运行都跳过，按触发时间倒序向前找）；本次行覆盖率严格低于基准（保留两位比较）判下降：账本 `coverage.lineBaseline` 记 `{ runId, line }`、`coverage.lineAlert` 为 true，摘要写「较基准 ◇% 下降 ◇%，告警」，界面行覆盖率行以告警样式显示本次值、基准值与下降幅度；未低于时 `lineBaseline` 照记基准、`lineAlert` 为 false，摘要写「基准 ◇%，未下降」。相等不算下降。分支与行两个指标的比较互不影响——仅行下降时分支句照常写未下降，仅分支下降时行句照常写未下降。
- **SPEC-04 界面显示行覆盖率行**：「定时测试结果」区最近一次运行摘要卡与历史运行展开，在分支覆盖率行之后显示行覆盖率行——说明行（无基准 / 未下降）用样式类 `.cron-coverage-line-note`、文字与摘要行覆盖率句一致；下降告警行用样式类 `.cron-coverage-line-alert`、沿用分支覆盖率告警行的句式「行覆盖率 ◇%，较基准 ◇% 下降 ◇%，告警」（两类的样式分别与分支覆盖率的 `.cron-coverage-note` / `.cron-coverage-alert` 一致）；行覆盖率未采集到时不显示行覆盖行；失败运行照常按本次采集结果展示；历史展开按该轮运行自身的账本字段渲染。行覆盖率行的界面词条中英文同步（词条键随中文原文变化）。

### 界面文案

- **SPEC-05 页面说明文字随行为更新**：定时任务面板底部说明第三行与空状态提示改为「同时统计分支覆盖率、行覆盖率与用例执行耗时，任一覆盖率下降就告警」的口径，其余行不动；中英文同步更新（词条键随中文原文变化）。定稿中文——底部说明第三行：「全量测试同时统计分支覆盖率、行覆盖率与用例执行耗时：分支覆盖率与行覆盖率各自和本项目最近一次成功且采集到该指标的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。」；空状态提示：「定时任务按 cron 表达式（分 时 日 月 周）到点自动在服务端跑一遍 npm test（先 lint 再全部测试文件），同时统计分支覆盖率、行覆盖率与用例执行耗时，任一覆盖率下降或有用例超过 2 秒就告警。结果在顶栏「全局」面板的「定时测试结果」区查看。点「新建定时任务」创建第一条。」。定稿英文——底部说明第三行：「The full run also tracks branch coverage, line coverage and per-case durations: branch coverage and line coverage are each compared with the most recent successful full run of the same project that collected that metric, and an alert is raised when either drops; a case that takes longer than its limit also raises an alert — the limit is 2 seconds for cases without a registered exception, and cases with a registered exception (register on the slow-case alert block) are judged by the registered limit; when there is no comparable baseline or this run collected no coverage, the panel says so plainly and it is not treated as a problem.」；空状态提示：「Scheduled tasks run npm test (lint first, then all test files) automatically on the server at the cron schedule (minute hour day month weekday), and also track branch coverage, line coverage and per-case durations, alerting when either coverage drops or a case takes over 2 seconds. Results appear under "Scheduled test results" in the Global panel. Click "New scheduled task" to create the first one.」。

### 界面设计

- 展示位置沿用现状：顶栏「全局」面板的「定时测试结果」区（最近一次运行摘要卡 + 历史运行展开），不新增页面。
- 行覆盖率：摘要卡在分支覆盖率行之后显示一行行覆盖率说明（`.cron-coverage-line-note`，灰色小字，样式与 `.cron-coverage-note` 一致），内容为「行覆盖率 ◇%」加比较结论（暂无比较基准 / 基准 ◇%，未下降）；行覆盖率下降时该行变为告警样式 `.cron-coverage-line-alert`（样式与 `.cron-coverage-alert` 一致，沿用现有告警配色，深浅色主题各自适配），文字为「行覆盖率 ◇%，较基准 ◇% 下降 ◇%，告警」，不需要用户展开即可看到。分支覆盖率行保持现状不动；行覆盖率未采集到时不显示行覆盖行。历史运行展开明细同样按该轮账本字段渲染行覆盖率行。空态、加载态沿用现状；失败运行下两行覆盖率照常按本次采集结果展示。
- 交互演示：条目目录 `ui-demo.html`（浏览器直接打开、无外部依赖），可切换「未下降 / 行覆盖下降 / 暂无基准 / 未采集」四种状态，查看摘要卡两行覆盖率与摘要句的文案与样式。

#### 界面展示

[ui-demo.html](./ui-demo.html)——可交互演示：四种运行状态下的行覆盖率行、分支覆盖率行与摘要句文案。

### 验收条件

- [ ] 全量测试输出带覆盖率报告时，运行账本 `coverage.line` 记录整卷行覆盖率（保留两位小数），`coverage.branch` 口径不变（SPEC-01）。
- [ ] 运行摘要在分支覆盖率句后追加行覆盖率句，三种比较结论的句式与分支覆盖率一致；未采集到报告时摘要不变（SPEC-02）。
- [ ] 行覆盖率与「最近一次成功且采集到行覆盖率」的运行按两位小数比较，严格下降记 `lineBaseline` 与 `lineAlert` 并在摘要与界面告警；相等不算下降；分支与行两个指标结论互不影响（SPEC-03）。
- [ ] 摘要卡与历史展开在分支覆盖率行后显示行覆盖率行（`.cron-coverage-line-note` / `.cron-coverage-line-alert`），未采集到时不显示（SPEC-04）。
- [ ] 定时任务面板底部说明第三行与空状态提示写明行覆盖率统计口径，中英文同步（SPEC-05）。
