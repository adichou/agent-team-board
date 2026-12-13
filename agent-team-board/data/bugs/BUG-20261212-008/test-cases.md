# 测试用例 — BUG-20261212-008 定时测试失败：H4 Skill 回执速查与 CLI 帮助按结果说明必填参数 等 23 条用例

本文是本单的用例清单：先统计，再按预期行为分组。每条用例写清准备什么数据、从哪里操作、期待什么结果，以及对应的测试文件与方法。怎么运行、当前红绿情况见文末「运行命令与当前结果」。每条失败用例的根因和去向见 [README](./README.md) 的「逐条根因」表。

## 用例统计

- 本单登记的红灯用例：**6 条**，分布在 5 个文件。其中 5 条是既有用例、断言不改（修产品或等外部条件后转绿），1 条是本轮按人工确认的口径新写的（补做定时器补做完成后不再空转）。
- 分析阶段已直接修订并实测转绿的既有用例：**10 条**（8 个文件），见下方「用例影响」表，不登记为红灯。
- 不在本单、由其他条目处理的失败用例：**9 条**，见「未覆盖范围」。
- 分组：

| 预期行为 | 用例 | 数量 | 文件 |
| --- | --- | --- | --- |
| EXPECT-01 领取指引补回文档范围与界面演示要求 | SC-01、SC-02 | 2 | `ui/tasks/refine-agent.test.mjs` |
| EXPECT-02 根 AGENTS.md 瘦身版落盘后过时表述用例通过 | SC-03 | 1 | `bin/agent/skill-reorg-req-20261211-010.test.mjs` |
| EXPECT-03 没有待补做事项时不安排补做兜底定时器 | SC-04、SC-05 | 2 | `ui/tasks/cron-tick-idle-req-20261208-006.test.mjs`、`ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs` |
| EXPECT-04 真实执行两段脚本的用例在带 --test-reporter 参数的测试命令下可执行并读到分支覆盖率 | SC-06 | 1 | `bin/tasks/cron-real-two-step-req-20261209-001.test.mjs` |

这 6 条红灯用例的归属：SC-01、SC-02、SC-04、SC-06 是 BUG-20260910-011、REQ-20261208-006、REQ-20260907-012 等条目的已确认用例，本单不改它们的断言来「制造通过」；SC-03 是 REQ-20261211-010 的已确认用例，同样不改，等根文档落盘；SC-05 是本单新增。

**返工定稿（2026-12-13，run-20261213-031454-0952）**：开发轮 run-20261213-982 修完 EXPECT-01 / EXPECT-03 后上报，被「已确认用例保护」拦下——开发按下方「用例影响」表同步修订了 REQ-20261211-009 的已确认用例 `testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests`，修订与认领基线冲突，按拦截路径 2 交回分析。本轮只做一件事：把该用例按 test-cases.md 已写明的「真实延后路径播种」口径正式定稿（用例文件与断言开发阶段已改好，本轮核实与停放实现一致并复跑通过），**没有新增登记用例**，上面 6 个引用块原样保留。返工原因与修订决定全文见 [design.md](./design.md)「返工记录」。

**红绿现状（2026-12-13 交回分析复核轮起）**：6 条登记用例在停放工作区里全部通过——SC-01、SC-02、SC-04、SC-05 随 EXPECT-01 / EXPECT-03 的产品修复转绿（改动停放在工作区，未合回 dev）；SC-03 随 dev 提交中英文根协作规则瘦身版（11e3f5c9 / ab8fcde1）转绿；SC-06 在人工授权的本地链接 litenvi-node 1.2.0（b9ac4d6）下通过，但 npm 上 litenvi-node 最新仍是 1.1.0，正式依赖环境下它保持红灯，等上游 REQ-20261212-001 发版并升级依赖。

### 用例影响（既有用例）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| H4 Skill 回执速查与 CLI 帮助按结果说明必填参数 | `scripts/tests/bin/agent/receipt-usage-hint.test.mjs` · `test_H4_Skill_回执速查与_CLI_帮助按结果说明必填参数` | 随迁（REQ-20261211-010 技能改名） | 读取路径从 `skills/agent-team-board/SKILL.md` 改为 `skills/atb-req/SKILL.md`；三条文字断言不变 | 已修订，转绿 | `node --test scripts/tests/bin/agent/receipt-usage-hint.test.mjs` |
| SC-02 说明段落全部消失，命令一条不少（原「共 107 行」） | `scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · `testProseRemovedAndCommandsIntact` | 随迁（REQ-20261212-001 新增两条命令） | 行数 107 → 109；「既有命令」清单加 `atb loop mergeback`、`atb loop fulltest`；用例名里的行数同步 | 已修订，转绿 | `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` |
| SC-CRONFOOT-01 / SC-CRONFOOT-02 | `scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs` · `testCronFooterZhListsTwoSteps`、`testCronFooterEnFollowsLanguage` | 随迁（REQ-20261211-004） | 底部说明第三行的中英文定稿文字 | 已修订，转绿 | `node --test scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs` |
| SC-QA-02 | `scripts/tests/ui/tasks/cron-tasks-result-qa-req-20261204-002.test.mjs` · `testEnglishCopyForLintExcludedCoverageAndSlowCases` | 随迁（REQ-20261211-004） | 耗时告警英文 `took longer than 2 seconds` → `over the limit` | 已修订，转绿 | `node --test scripts/tests/ui/tasks/cron-tasks-result-qa-req-20261204-002.test.mjs` |
| SC-01 运行结果区位于任务卡片与底部说明之间 | `scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs` · `testResultRegionSitsBetweenTaskCardAndFooter` | 随迁（REQ-20261210-011 下线 AI 测试） | 页签集合六个 → 五个 | 已修订，转绿 | `node --test scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs` |
| SC-02 目录结构与技术栈文件就位 | `scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` · `testSkillDirectoryStructureWithTechFiles` | 随迁（REQ-20261211-011 把 `atb-test-writing.md` 迁出插件包；人工答复由本单改） | 去掉「`skills/atb-req/atb-test-writing.md` 应存在」；改为断言它不在 atb-req 下、`skills/atb-refine-ext/SKILL.md` 与 `skills/atb-refine-ext/test-writing.md` 存在 | 已修订，转绿 | `node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` |
| SC-05 references 条件表述与测试规范抽取 | 同文件 · `testReferencesConditionalWordingAndTestWriting` | 同上 | 「ATB 专属测试要求」改到 `skills/atb-refine-ext/test-writing.md` 读取；保留 `no-missing-test-comment`、不重复通用原则的断言不变 | 已修订，转绿 | 同上 |
| SC-LITENVI-BUGDOC-02 分析指令区分需求规格与Bug预期行为 | `scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs` · `testBugAnalysisInstructions` | 随迁（REQ-20261211-010 SPEC-16 提示词瘦身） | 「应含分组依据」改为「给出 `skills/atb-refine/SKILL.md` 路径、不含内联分组依据」；执行者指引断言含技能入口路径与 v2 做法；三段式断言不变 | 已修订，转绿 | `node --test scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs` |
| SC-08 重新生成后摘要区同步更新 | `scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` · `testSummaryFollowsRegeneration` | 随迁（REQ-20261211-008 摘要逐项 OK） | 生成后的断言从「配置变更 · 新增 0」改为「配置变更 · OK」且不残留「新增 1」 | 已修订，转绿 | `node --test scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` |
| 界面缺陷必须补演示才可完成 / 页面接受需求后才能启动分析并由 Agent 领取 | `scripts/tests/ui/tasks/refine-agent.test.mjs` · 2 个方法 | EXPECT-01 | 无 | 保留不改，当前红灯：修 `refine next` 文本输出 | 见下方 SC-01、SC-02 |
| SC-08 过时表述按现状修正（技能重组） | `scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` · `testOutdatedWordingFixedInCommandsAndAgents` | EXPECT-02 | 无 | 保留不改，当前红灯：等根文档提交到 dev | 见下方 SC-03 |
| 拨快一小时到期检查触发降到个位数 | `scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs` · `testCronDueCheckIdleEliminated` | EXPECT-03 | 无（人工选「改产品」，用例不改） | 保留不改，当前红灯 | 见下方 SC-04 |
| testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests | `scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` · `testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests` | EXPECT-03（连带影响） | 该用例在服务启动后直接往磁盘写一条延后标记、不发列表请求，就期待服务端定时器补做。按人工确认的口径，没有待补做事项时不排定时器，延后标记由真实收口流程写入时才拉起定时器——直接写文件的播种方式就不再代表真实场景 | 开发改产品时同步修订（开发阶段已改完；上报被已确认用例保护拦下，经 run-20261213-982 交回分析，返工轮 run-20261213-031454-0952 正式定稿）：播种改为真实延后路径——真实 CLI 认领建工作区（按用例约定回写认领锁 utimes 制造超过 24 小时阈值的长开发形态，到点互斥放行运行启动），lint 段经 npm 替身闸门保持运行中，运行中真实 CLI 上报被延后，放行后运行真实跑完、由运行收尾钩子拉起补做定时器补做；断言补做是真实合回（工作区记录删除、dev 前进含本单改动），并全程断言 /api/board 请求数为 0，不放宽任何预期。用例名与所属单号不变 | 修订后单跑 1 过 0 败（开发阶段与返工轮各复跑一次） | `node --test scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` |
| SC-2S-09 | `scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs` · `testRealExecutionCollectsBranchCoverage` | EXPECT-04 | 无 | 保留不改，当前红灯：等 litenvi-node 上游支持 | 见下方 SC-06 |

没有删除任何用例。

## 具体用例

### EXPECT-01 领取指引补回文档范围与界面演示要求：前置环境为项目未引入或已引入 litenvi、各有一条已接受的界面类 Bug 与一条已接受的需求；操作为 Agent 执行 atb refine next 并读文本输出；预期结果是领取界面类 Bug 的输出含「涉及 UI 的 Bug…同样须提供界面展示」和演示文件 ui-demo.html，领取需求的输出写明要补的文档范围，v1 的技能路径说明保留。

#### 正常流程

##### SC-01 界面类 Bug 的领取指引覆盖界面演示要求（分析阶段登记；EXPECT-01 修复后转绿）

- 对应预期行为：EXPECT-01。
- 前置数据：一条已接受的界面类 Bug（按钮缺陷，说明待补充），通过页面启动分析。
- 真实入口操作：模拟 Agent 执行 `atb refine next --by <会话名>`，读文本输出。
- 明确预期：输出含条目编号、缺失原因「涉及 UI 需界面展示」、「涉及 UI 的 Bug…同样须提供界面展示」和演示文件名 `ui-demo.html`。
- 独立观测：命令的文本输出。
- 实际文件/方法：`scripts/tests/ui/tasks/refine-agent.test.mjs` · `test_界面缺陷必须补演示才可完成`。
- 当前结果：登记时红灯（断言「领取指引应覆盖 UI Bug」）；EXPECT-01 产品修复后转绿，开发阶段与返工轮复跑均通过。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/refine-agent.test.mjs",
  "method": "test_界面缺陷必须补演示才可完成"
}
```

##### SC-02 需求的领取指引写明文档范围（分析阶段登记；EXPECT-01 修复后转绿）

- 对应预期行为：EXPECT-01。
- 前置数据：一条待接受的需求；页面上接受它并点「开始」。
- 真实入口操作：模拟 Agent 执行 `atb refine next --by <会话名>`，读文本输出。
- 明确预期：输出含需求编号和「需求只补 README」（现行用例的断言；v2 项目下对应「需求补 README 与测试用例」）。
- 独立观测：命令的文本输出。
- 实际文件/方法：同文件 · `test_页面接受需求后才能启动分析并由_Agent_领取`。
- 当前结果：登记时红灯（断言「领取指引应说明需求文档范围」）；EXPECT-01 产品修复后转绿，开发阶段与返工轮复跑均通过。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/refine-agent.test.mjs",
  "method": "test_页面接受需求后才能启动分析并由_Agent_领取"
}
```

### EXPECT-02 根 AGENTS.md 瘦身版落盘后过时表述用例通过：前置环境为 dev 上已提交 REQ-20261211-010 SPEC-19 的 AGENTS.md 与 AGENTS_en.md 瘦身版；操作为执行 atb help 后读取仓库真实文件；预期结果是 AGENTS.md 指向 skills/atb-req/SKILL.md 且不复述 refine done 核验明细，AGENTS_en.md 同步指向 atb-req，用例本身不改。

#### 正常流程

##### SC-03 根 AGENTS.md 过时表述修正（分析阶段登记，当前红灯）

- 对应预期行为：EXPECT-02。
- 前置数据：dev 上的 `AGENTS.md`、`AGENTS_en.md`、`commands/dev.md`、`commands/board.md`。
- 真实入口操作：先经模拟 Agent 执行一次真实的 `atb help`，再读上述真实文件。
- 明确预期：两份命令文件不再出现已下线的人工动作；`AGENTS.md` 指向 `skills/atb-req/SKILL.md`、不复述 refine done 核验明细、不再指向旧技能路径；英文版同步指向 atb-req。
- 独立观测：仓库文件内容。
- 实际文件/方法：`scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` · `testOutdatedWordingFixedInCommandsAndAgents`。
- 当前结果：登记时红灯（「AGENTS.md 应指向 skills/atb-req/SKILL.md」）。dev 已提交中英文瘦身版（11e3f5c9 / ab8fcde1）后转绿，返工轮与本轮复核均验证通过。用例本身从未改。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs",
  "method": "testOutdatedWordingFixedInCommandsAndAgents"
}
```

### EXPECT-03 没有待补做事项时不安排补做兜底定时器：前置环境为服务运行中的已初始化看板项目；系统触发为服务启动、项目登记、看板列表请求与延后标记写入；预期结果是没有待补做的延后合回时不排补做定时器，有待补做事项时按 ATB_CRON_TICK_MS 兜底节奏调度补做，补做完成且无剩余待补做事项后定时器停止，定时测试运行中照旧让路。

#### 正常流程

##### SC-04 拨快一小时到期检查触发降到个位数且任务照常启动（分析阶段登记，断言不改；EXPECT-03 修复后转绿）

- 对应预期行为：EXPECT-03（没有待补做事项时不排补做定时器）。
- 前置数据：虚拟时钟固定在某个时刻（10:00:30）；一条 `7 * * * *` 的定时任务；npm 命令替身负责给出测试输出；没有任何待补做的延后合回。
- 真实入口操作：打开看板、经公开接口创建任务，把虚拟时钟拨快一小时。
- 明确预期：到点任务照常启动并落执行账本；调度模块的定时器触发次数不超过 10 次。
- 独立观测：npm 替身的调用记录、执行账本文件、定时器触发计数。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs` · `testCronDueCheckIdleEliminated`。
- 当前结果：登记时红灯（实际 36003 次，其中约 36000 次来自按兜底节奏固定自排的补做定时器）；EXPECT-03 产品修复后转绿（触发计数降到个位数），开发阶段与返工轮复跑均通过。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs",
  "method": "testCronDueCheckIdleEliminated"
}
```

##### SC-05 延后合回补做完成后补做定时器不再按固定节奏空转（分析轮新增红灯用例；EXPECT-03 修复后转绿）

- 对应预期行为：EXPECT-03（有待补做事项时补做发生；补做完成且无剩余待补做事项后定时器停止）。
- 前置数据：虚拟时钟固定在 10:00:30；一条带延后标记的手工开发运行记录（没有工作区记录，补做按「残留标记直接清除」通路清掉标记）；npm 命令替身。
- 真实入口操作：打开看板、经公开接口创建 `7 * * * *` 定时任务；推进 5 秒让补做发生；等标记清除后清零触发计数，再拨快一小时。
- 明确预期：延后标记被清除（补做已发生）；之后一小时里到点任务照常启动，调度模块的定时器触发次数不超过 10 次。
- 独立观测：运行记录文件里的延后标记、npm 替身的调用记录、执行账本文件、定时器触发计数。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs` · `testIdleCatchUpLoopStopsWhenNothingDeferred`。
- 当前结果：登记时红灯（实际 36002 次——补做完成后补做定时器仍在按兜底节奏自排）；EXPECT-03 产品修复后转绿，开发阶段与返工轮复跑均通过。
- 装配说明：这条用例独立成文件。补做定时器的句柄登记在调度模块的模块级表里，同一进程里先跑过的用例解绑时钟后句柄还留在表内，后跑的用例不会再拉起定时器，计数会失真（实测放在 `cron-tick-idle` 文件里排第二个跑，一小时只触发 3 次，是假象）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs",
  "method": "testIdleCatchUpLoopStopsWhenNothingDeferred"
}
```

### EXPECT-04 真实执行两段脚本的用例在带 --test-reporter 参数的测试命令下可执行并读到分支覆盖率：前置环境为 lint 与 test:coverage 都是真实脚本的真实夹具项目；操作为经真实 atb serve 的公开接口手动触发一次运行；预期结果是两个脚本的标记文件都存在、运行通过、覆盖率是大于 0 的数值，由 litenvi-node 上游支持后达成。

#### 正常流程

##### SC-06 真实执行两个脚本读到大于 0 的分支覆盖率（分析阶段登记，当前红灯，等上游）

- 对应预期行为：EXPECT-04。
- 前置数据：真实临时夹具项目——lint 和测试样例都是真实脚本，执行后各写一个标记文件；测试样例有只走一支的分支。
- 真实入口操作：经真实 `atb serve` 的公开接口创建定时任务并手动触发一次运行，等运行落到终态。
- 明确预期：两个标记文件都存在；运行通过，lint 段通过、测试段记已运行；覆盖率是大于 0 的数值。
- 独立观测：夹具目录里的标记文件、执行账本里的运行记录。
- 实际文件/方法：`scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs` · `testRealExecutionCollectsBranchCoverage`。
- 当前结果：登记时红灯（测试进程的标记文件缺失——litenvi-node 1.1.0 的内置 node 命令不支持 `--test-reporter`）。经人工授权，停放工作区以本地链接的 litenvi-node 1.2.0（b9ac4d6）复跑通过；清单仍锁定 1.1.0（npm 最新仍是 1.1.0），正式依赖环境下保持红灯，等上游（litenvi-node REQ-20261212-001，in-progress）发版并升级依赖。能力缺口说明见 README 的 EXPECT-04。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs",
  "method": "testRealExecutionCollectsBranchCoverage"
}
```

### 随迁已转绿的既有用例（不登记红灯）

上一轮登记的 4 条「待开发修订」的用例（`skill-reorg` 的 SC-02、SC-05，`litenvi-bug-doc` 的 SC-LITENVI-BUGDOC-02，`retire-batch-settings` 的 SC-08）本轮已按新规格直接修订并实测转绿，连同上一轮已转绿的 6 条，共 10 条，明细与修订原因见上方「用例影响」表。它们已通过，不是本单新行为的红灯，本文不登记引用块。

## 未覆盖范围

下面 9 条失败用例不在本单，不计入上面的统计：

- UC-1 SC-BUILD-FLOW-13（build-workflows）、SC-CONFIRM-14（confirms）、SC-TASK-VERIFY-01（verify-async）、testSyncCommandLogged…（perf-cmd-log）这 4 条由 REQ-20261211-009「离开需求模块停止主刷新」引起。（结论：不做——人工答复并入 BUG-20261212-006，由该单统一修订和验证；不能靠恢复主刷新让它们变绿）
- UC-2 SC-MR-01（cron-run-now）、SC-08（cron-stage-marker）、SC-01（cron-stage-run）、SC-2S-01（cron-two-step-order）这 4 条是开板虚拟时钟被拨快导致的时间戳断言失败。（结论：不做——归 BUG-20261211-010、BUG-20261212-003，那两单已登记并写明需要人工决策，本单不重复改）
- UC-3 SC-TP-01（cron-run-trigger）。（结论：不做——归 BUG-20261212-007，AI 页签横幅是否恢复待那单定口径）
- UC-4 没有重跑全量测试：本轮只单跑了登记的 20 个文件加本单新增的 1 个文件，确认这 24 条稳定失败；定时任务当时和多个开发任务并行、CPU 有争抢，可能还有负载放大出来的失败没有列进来。（结论：不做——全量测试结果由看板上的定时任务「每天自动化测试」负责产出，本单修完后以它的下一次运行结论为准）
- UC-5 REQ-20261211-010 自己的用例里，SC-08 之外的条目（例如 SC-12、SC-13）本轮单跑通过，但 REQ-20261211-010 还在进行中，后续改动可能带来新的失败。（结论：不做——那是 REQ-20261211-010 自己的范围，本单只处理已经失败的用例）

## 运行命令与当前结果

```bash
# 本单登记的 6 条红灯用例所在的 5 个文件
node --test scripts/tests/ui/tasks/refine-agent.test.mjs
node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
node --test scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs
node --test scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs
node --test scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs

# 分析阶段已修订、应保持通过的 8 个文件
node --test scripts/tests/bin/agent/receipt-usage-hint.test.mjs \
  scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
node --test scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs \
  scripts/tests/ui/tasks/cron-tasks-result-qa-req-20261204-002.test.mjs \
  scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs
node --test scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs \
  scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs

# 静态检查（项目真实配置，要求 0 错误 0 警告）
npm run lint
```

- 分析阶段（2026-12-12，本单工作区，基于 dev 提交 ac6f7b2e）的结果：
  - 红灯用例所在的 5 个文件：`refine-agent` 12 过 2 败；`skill-reorg` 11 过 1 败（SC-02、SC-05 修订后已转绿）；`cron-tick-idle` 0 过 1 败；`cron-idle-catchup-stop-bug-20261212-008` 0 过 1 败；`cron-real-two-step` 1 过 1 败。
  - 已修订的 8 个文件：全部通过（`receipt-usage-hint` 1 过、`help-no-item-ids` 6 过、`cron-footer` 4 过、`cron-tasks-result-qa` 9 过、`cron-tasks-result` 6 过、`litenvi-bug-doc` 2 过、`retire-batch-settings` 8 过）。
  - `npm run lint`：0 错误 0 警告。
- 开发阶段（2026-12-13，本单工作区）复跑的结果：
  - 修完 EXPECT-01 / EXPECT-03 后：`refine-agent` 14 过 0 败（SC-01、SC-02 转绿）；`cron-tick-idle` 1 过 0 败、`cron-idle-catchup-stop-bug-20261212-008` 1 过 0 败（SC-04、SC-05 转绿，触发计数分别为个位数）；连带修订并复跑通过：`deferred-mergeback-server-timer` 1 过（真实延后路径播种）、`deferred-mergeback-async` 1 过、`cron-manual-dev-mergeback` 1 过、`cron-manual-dev-defer` 2 过。
  - 已修订保持绿的 8 个文件复跑全部通过（7 + 19 + 10 = 36 过 0 败）。
  - 仍红灯的 2 条都是文档记录的外部依赖，不是本单实现问题：`skill-reorg` SC-08（「AGENTS.md 应指向 skills/atb-req/SKILL.md」——等根文档提交到 dev，EXPECT-02）；`cron-real-two-step` SC-2S-09（「测试进程应真实执行过（标记文件缺失）」——等 litenvi-node 上游支持 `--test-reporter`，EXPECT-04）。
  - `npm run lint`：0 错误 0 警告（退出码 0）。
- 返工定稿轮（2026-12-13，run-20261213-031454-0952，停放工作区）复核的结果：
  - `deferred-mergeback-server-timer` 单跑 1 过 0 败（约 0.6 秒）——修订后的「真实延后路径播种」与停放实现一致。
  - EXPECT-01 / EXPECT-03 关联的三个文件复跑全部通过：`refine-agent` 14 过 0 败、`cron-tick-idle` 1 过 0 败、`cron-idle-catchup-stop-bug-20261212-008` 1 过 0 败（SC-01、SC-02、SC-04、SC-05 保持绿）。
  - 仍红灯的 2 条维持登记、未复跑（证据沿用上一行开发阶段 2026-12-13 的复跑记录）：`skill-reorg` SC-08（等根文档提交到 dev，EXPECT-02）；`cron-real-two-step` SC-2S-09（等 litenvi-node 上游支持 `--test-reporter`，EXPECT-04）。
  - `npm run lint`：0 错误 0 警告（退出码 0）。
- 开发复工轮（2026-12-13，run-20261213-985，重新认领并合入 dev 最新提交后）复跑的结果：与上一轮完全一致——SC-01、SC-02、SC-04、SC-05 转绿（`refine-agent` 14 过、`cron-tick-idle` 1 过、`cron-idle-catchup-stop-bug-20261212-008` 1 过），连带回归 5 条通过（`deferred-mergeback-server-timer` 1、`deferred-mergeback-async` 1、`cron-manual-dev-mergeback` 1、`cron-manual-dev-defer` 2），随迁 10 条通过（7 个文件共 36 过）；SC-03、SC-06 复跑确认仍为登记时的红灯且失败原因一致（外部条件未变）。`npm run lint` 0 错误 0 警告（退出码 0）。合回前验证要求登记用例全绿，两条外部红灯未解除前本单无法收口——已声明 hold 交人工决策（等上游还是拆单），明细见 [test-report.md](./test-report.md)。

### 续跑复核（2026-12-13）

- 沿用领取时的 6 条具名用例引用。两项外部条件的验证没有引入新的产品行为。
- 在本单停放工作区执行 `node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs`。共 12 过、1 败。SC-06 在本地链接的 litenvi-node 1.2.0（b9ac4d6）下通过。SC-03 因工作区中的旧版 AGENTS.md 失败。
- 用 `git show dev:AGENTS.md` 和 `git show dev:AGENTS_en.md` 核对了 dev 上的新版入口。开发同步 dev 后需复跑 SC-03，并用正式依赖版本复跑 SC-06。

### 本地依赖授权后的复工验证（run-20261213-1001）

- 同步 dev 后重跑，SC-03 通过。经人工授权，以现有本地链接的 litenvi-node 1.2.0（b9ac4d6）复跑，SC-06 通过。
- 关联文件共 68 条通过、3 条失败，唯一失败文件为 `help-no-item-ids-req-20261207-005.test.mjs`。SC-01、SC-05 检出条目编号，SC-02 检出用法 110 行，均由新增的 `atb loop fulltest --rerun` 帮助行造成，归 BUG-20261213-003。

### 交回分析复核轮（2026-12-13，run-20261213-161437-6785）

- 背景：开发轮上报后，合回前验证在依赖安装一步失败（`spawnSync npm ETIMEDOUT`，合回后复验未运行），人工把条目退回已接受交回分析。本单的产品改动与用例修订完整停放在工作区，本轮不重做实现，只复核红绿现状并同步文档；没有新增登记用例，6 个引用块与领取时记录逐字一致。
- 停放工作区（含 dev 至 14bb8d2b 的全部提交，即包含 BUG-20261213-003 的修复）复核结果：
  - `npm run lint`：0 错误 0 警告（退出码 0）。
  - 登记红灯所在的 5 个文件 **73 过 0 败，全部转绿**：`refine-agent` 14 过（SC-01、SC-02）、`cron-tick-idle` 1 过（SC-04）、`cron-idle-catchup-stop-bug-20261212-008` 1 过（SC-05）、`skill-reorg` 12 过（SC-03 随 dev 提交瘦身版转绿）、`cron-real-two-step` 2 过（SC-06 在人工授权的本地链接 litenvi-node 1.2.0 下通过；清单锁定的 1.1.0 在 npm 上仍是最新版，正式依赖环境下该条保持红灯）。
  - 随迁 10 条所在的 7 个文件保持通过：`receipt-usage-hint` 1 过、`help-no-item-ids` 8 过（上轮 3 条失败已由 dev 上的 BUG-20261213-003 修复 26c09804 / 94a63dd3 解除，本轮 0 败）、`cron-footer` 4 过、`cron-tasks-result-qa` 9 过、`cron-tasks-result` 6 过、`litenvi-bug-doc` 2 过、`retire-batch-settings` 8 过。
  - 连带回归 4 个文件保持通过：`deferred-mergeback-server-timer` 1 过、`deferred-mergeback-async-bug-20261210-001` 1 过、`cron-manual-dev-mergeback-req-20261201-011` 1 过、`cron-manual-dev-defer-req-20261201-011` 2 过。
- 本轮只改条目文档（README / test-cases.md / design.md），未改测试文件与产品源码。

### 复开发核对（2026-12-13，run-20261213-1005）

- 重新认领后核对现状：`npm run lint` 0 错误 0 警告（退出码 0）；登记红灯所在的 5 个文件 30 过 0 败——`refine-agent` 14 过（SC-01、SC-02）、`skill-reorg` 12 过（SC-03）、`cron-tick-idle` 1 过（SC-04）、`cron-idle-catchup-stop-bug-20261212-008` 1 过（SC-05）、`cron-real-two-step` 2 过（SC-06 在人工授权的本地链接 litenvi-node 1.2.0 下通过；该检出自授权留痕的 b9ac4d6 前进到 5eb3ba9，仅文档提交，代码未变）。npm 上最新仍是 1.1.0，正式依赖环境下 SC-06 保持红灯，等上游 REQ-20261212-001 发版并升级依赖。
- 随迁 10 条所在的 7 个文件保持通过（38 过 0 败）：`receipt-usage-hint` 1、`help-no-item-ids` 8、`cron-footer` 4、`cron-tasks-result-qa` 9、`cron-tasks-result` 6、`litenvi-bug-doc` 2、`retire-batch-settings` 8。
- 连带回归 4 个文件保持通过（5 过 0 败）：`deferred-mergeback-server-timer` 1、`deferred-mergeback-async` 1、`cron-manual-dev-mergeback` 1、`cron-manual-dev-defer` 2。
- 本轮没有新增产品改动、没有新增或修订用例，只更新条目文档红绿现状。
