# BUG-20261201-003 用例文档

对应 README：[README.md](./README.md)（问题现象、复现步骤、预期行为）。本文分两部分：先用「用例统计」说清一共有多少用例、哪些是本单新增的红灯用例、哪些是本单修订的既有用例；再按预期行为逐项列出具体用例。

## 用例统计

**一句话结论**：本单新增 4 条红灯用例（修复前必红、修复后转绿），修订 25 条既有用例（24 条补样例注释单号 + 1 条 SC-24 改写），这 25 条修订后已全部通过；另有 10 条红灯（App Store Connect 9 条、`app.js` 注释 1 条）待对应条目负责人决定，本单不改、不登记。

### 按预期行为的用例分布

| 预期行为 | 本单新增红灯用例 | 本单修订的既有用例 | 合计 |
| --- | --- | --- | --- |
| EXPECT-01 定时任务如实报告 lint 与测试结果 | 3（SC-TR-01、02、03） | 0 | 3 |
| EXPECT-02 「命令」页不再列出 pack | 1（SC-PK-01） | 0 | 1 |
| EXPECT-03 样例用例注释带单号 | 0（修订后即绿，见下方说明） | 24（三个文件） | 24 |
| EXPECT-04 SC-24 改写 | 0（改写后即绿） | 1（testPackedSkillContract） | 1 |
| 合计 | 4 | 25 | 29 |

为什么 EXPECT-03、EXPECT-04 不登记 `code-ref-js` 引用块：本单是新条目，领取时用例文档还不存在，现在写进来的任何引用块都会被 `refine done` 当作「本轮新登记」并要求真实红灯；而这两项的本质是**把既有用例修回绿**，修订完成后它们就是绿的，登记进去会被判「不是红灯」而退回。因此这两项只在下文「用例影响」表里按文件 + 方法名逐条定位，供人工核对与开发复跑。

### 涉及的测试文件与入口分区

项目启用 `atb/no-undeclared-entry-in-test`，各文件按 `test-entry.md` 归区：

| 文件 | 分区 | 入口与调用的 helper 链 |
| --- | --- | --- |
| `scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs`（新增） | `ui/` | 启动 `atb serve` → 浏览器进入首页 → `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）；环境边界：`litenvi-node/lite-cmd-mgr.mjs`（npm 命令替身）、`litenvi-node/lite-timer.mjs`（时钟，经 `node:module` register hook 注入 `scripts/lib/cron-tasks.mjs`） |
| `scripts/tests/ui/commands/command-pack-removed-bug-20261201-003.test.mjs`（新增） | `ui/` | 启动 `atb serve` → 浏览器进入首页 → `i_openCommands`（`scripts/tests/lib/commands-util.mjs` → `i_openBoard`） |
| `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs`（修订） | `bin/` | `i_createMockAgent` 驱动真实 `atb refine next / done`；lite-fs / lite-child_process / lite-cmd-git / lite-process |
| `scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs`（修订） | `bin/` | 同上 |
| `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`（修订） | `bin/` | 同上 |

### 运行命令（工作区根目录执行）

```bash
# 本单新增红灯用例（修复前应 4 条全红，失败类型均为 AssertionError）
node --test scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs
node --test scripts/tests/ui/commands/command-pack-removed-bug-20261201-003.test.mjs
# 本单修订的既有用例（修订后应全部通过：12 + 31 + 18）
node --test scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
node --test scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
# lint（本轮改动过的 5 个测试文件，0 错误 0 警告）
npx eslint scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs scripts/tests/ui/commands/command-pack-removed-bug-20261201-003.test.mjs scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs --max-warnings 0
```

2026-12-01 在分析工作区实际执行结果：新增 4 条全部红灯（AssertionError，失败点见各用例「当前红灯原因」）；修订的 25 条所在三个文件 61 条全部通过；lint 0 错误 0 警告。

### 用例影响（既有用例修订说明）

**A. 24 条：只改临时样例用例的紧邻注释，断言不动（EXPECT-03）**

规格变化：BUG-20261127-006 把 `atb/no-missing-test-comment` 的单号检查恢复后，这三个文件里写给临时项目用的样例用例（`f_SOURCE` / `f_sampleCase` 生成的 `sample.test.mjs` 内容）紧邻注释没有 REQ-/BUG- 单号，临时项目里跑真实 ESLint 时被拦，用例在「完善应成功」的断言上失败。修订动作：把样例注释从 `/** 场景：… */` 改成 `/** 场景：REQ-20261008-001 … */`（单号取各文件既有的 `f_ID`）。输入、预期结果、副作用都不变——被测的是 ATB 的完善回执、入库与登记逻辑，样例注释只是让它通过临时项目的 lint。

| 用例编号与名称 | 实际文件 / 方法 | 所属条目 | 修订动作 | 修订后执行结果 |
| --- | --- | --- | --- | --- |
| SC-01 分析新增用例和文档随系统提交入库 | `refine-autocommit-bug-20261125-001.test.mjs` · `testNewAnalysisArtifactsCommitted` | BUG-20261125-001 | 样例注释补单号（改 `f_SOURCE`） | 通过 |
| SC-02 分析修订既有用例同样入库 | 同文件 · `testExistingAnalysisTestCommitted` | BUG-20261125-001 | 同上 | 通过 |
| SC-03 归属不明的分析测试阻止静默完成 | 同文件 · `testDirtyAnalysisTestBlocked` | BUG-20261125-001 | 同上 | 通过 |
| SC-05 提交失败后原运行可重试且不重复入库 | 同文件 · `testAnalysisCommitRetry` | BUG-20261125-001 | 同上 | 通过 |
| SC-06 取消分析提交后迟到回包不得复活完成 | 同文件 · `testCancelledAnalysisCommit` | BUG-20261125-001 | 同上 | 通过 |
| SC-07 分组提交部分成功后原运行重试不重复入库 | 同文件 · `testPartialGroupCommitRetry` | BUG-20261125-001 | 同上 | 通过 |
| SC-08 登记用例引用的夹具随测试组入库 | 同文件 · `testAnalysisFixtureCommitted` | BUG-20261125-001 | 同上 | 通过 |
| SC-09 并行完善回执各自入库且互不混入 | 同文件 · `testParallelRefineCommitsSerialized` | BUG-20261125-001 | 同上 | 通过 |
| SC-10 系统提交超时不得记完成 | 同文件 · `testAnalysisCommitTimeout` | BUG-20261125-001 | 同上 | 通过 |
| SC-11 仅有分析提交的条目重建后不得被判为已完成 | 同文件 · `testRebuildIgnoresAnalysisCommits` | BUG-20261125-001 | 同上 | 通过 |
| SC-12 分析产出入库后开发收口不重复提交 | 同文件 · `testDevCloseoutDoesNotRecommitAnalysis` | BUG-20261125-001 | 同上 | 通过 |
| SC-10 绿灯用例拒绝并定位名称 | `refine-verification-req-20261124-002.test.mjs` · `testGreenRejected` | REQ-20261124-002 | 样例注释补单号（改 `f_SOURCE`；SC-18 用的 `existing` 片段由 `f_SOURCE` 派生，随之修正） | 通过 |
| SC-12 模块加载失败不算红灯 | 同文件 · `testLoadFailureRejected` | REQ-20261124-002 | 同上 | 通过 |
| SC-15 有效红灯实际执行后完成 | 同文件 · `testValidRedExecutes` | REQ-20261124-002 | 同上 | 通过 |
| SC-18 红绿混合必须拒绝 | 同文件 · `testMixedRejected` | REQ-20261124-002 | 同上 | 通过 |
| SC-20 空悬异步被取消不算红灯 | 同文件 · `testCancelledRejected` | REQ-20261124-002 | 同上 | 通过 |
| SC-22 工具启动失败不当通过 | 同文件 · `testToolFailure` | REQ-20261124-002 | 同上 | 通过 |
| SC-23 核验拒绝后原运行可重试 | 同文件 · `testRetrySameRun` | REQ-20261124-002 | 同上 | 通过 |
| SC-25 运行超时与迟到回包不会完成 | 同文件 · `testTimeoutAndLateResult` | REQ-20261124-002 | 同上 | 通过 |
| SC-29 目标名称未执行拒绝 | 同文件 · `testUnmatchedNameRejected` | REQ-20261124-002 | 同上 | 通过 |
| SC-07 再次分析时领取前已登记的用例不再要求红灯 | `case-registration-req-20261125-004.test.mjs` · `testRerefineExemptsExistingRegistration` | REQ-20261125-004 | 样例注释补单号（改 `f_sampleCase` 模板） | 通过 |
| SC-17 释放后重领仍执行上一轮尚未核验的登记 | 同文件 · `testReleasedRefineStillVerifiesUnreviewedCases` | REQ-20261125-004 | 同上 | 通过 |
| SC-18 批次终止时尚未被领取的条目再次领取以领取时的文档为准 | 同文件 · `testSkippedPriorRunKeepsExistingRegistration` | REQ-20261125-004 | 同上 | 通过 |
| SC-19 在途运行被终止后条目又出局时再次领取仍核验上一轮未核验的登记 | 同文件 · `testAbortedRunBeforeSkipStillVerifiesUnreviewedCases` | REQ-20261125-004 | 同上 | 通过 |

**B. 1 条：SC-24 改写（EXPECT-04）**

| 用例编号与名称 | 实际文件 / 方法 | 所属条目 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 修订后执行结果 |
| --- | --- | --- | --- | --- | --- | --- |
| SC-24 分发技能同步核验合同（原名「打包技能同步核验合同」） | `refine-verification-req-20261124-002.test.mjs` · `testPackedSkillContract` | REQ-20261124-002 | 本单 EXPECT-04 | 输入：原「`atb pack` 输出到内存目录」改为「读取仓库 `skills/litenvi-refine/SKILL.md`」；删去「真实插件应可打包」1 条断言（被测命令已取消）；其余 5 条断言原样保留；方法名不变，所属条目的 `code-ref-js` 引用无需改动 | 改写。`atb pack` 已被 REQ-20261126-001 SPEC-05 删除，原用例报「未知命令：pack」；分发技能的验证对象变为 npm 包收录的仓库 `skills/` 目录 | 通过 |

**C. 不在本单修订范围内的 10 条红灯（待对应条目负责人决定）**

| 用例所在文件 | 条数 | 所属条目 | 处理 |
| --- | --- | --- | --- |
| `scripts/tests/ui/build/build-beta-boundary.test.mjs` | 5 | REQ-20261001-002 | 不改。见 README「待人工确认」第 1 条 |
| `scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs` | 4 | REQ-20261001-002 | 同上 |
| `scripts/tests/ui/i18n/i18n-wiring.test.mjs`（W1c：`app.js` 不得出现 `i18n`） | 1 | REQ-20261127-001 | 不改。见 README「待人工确认」第 2 条 |

**D. 核对过、确认不受本单影响的既有用例**

`scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs`（SC-CR-04～15）与 `cron-mutation-req-20261127-001.test.mjs`：它们验证的是输出**没有截断**时的 lint 失败、失败归属、重跑与变异测试路径，本单 EXPECT-01 明确这些路径不变，所以不改。其中 SC-CR-05（`test_SC_CR_05_lint失败测试未运行并提Bug`）是 EXPECT-01「真正的 lint 失败不变」那条的既有验证。

### 未覆盖范围

- 「开发落点」之外的真实 npm 进程行为（真实输出 12 万字符的内存占用、真实 Node 测试运行器输出格式）没有在用例里跑：用例通过 npm 命令替身构造等价输出，这是命令边界，不影响解析与判定逻辑的真实执行。
- 「复制结果与输出」按钮在截断场景下的纯文本没有单独写 UI 断言（界面规格表已写明口径，由开发按表实现；演示页有对应表现）。
- 摘要里的中文文案是否需要进 `scripts/web/i18n.js` 的动态英文词条：现有定时任务摘要都是服务端生成的中文串、界面原样显示，本单沿用；是否要补英文由开发按项目 i18n 口径核对，未写用例。

## 具体用例

### EXPECT-01 定时任务如实报告 lint 与测试结果

规格文字：前置是定时任务到期触发、npm test 的完整输出超过保存上限 12 万字符而被截断；系统在运行收尾时判定结果；预期 lint 通过就记通过、测试跑过就记已运行，摘要写明「输出过长已截断」并列出保留的失败用例，不写「lint 失败」「测试未运行」，测试实际跑过时变异测试照常执行并进入摘要。

三个用例共用同一套装配：真实看板页面与生产前后端；npm 由 `litenvi-node/lite-cmd-mgr.mjs` 的用户命令替身承接（`f_setupNpm`），输出是超过 12 万字符的受控 TAP / ESLint 文本（`f_longOutput` 保证长度超限且保存范围内没有汇总行）；重跑用 `f_setupRerun` 只截获 `node --test` 进程；时钟用 `lite-timer` 推进到触发分钟（`ATB_CRON_TICK_MS=100` 加速到期检查）。独立观测面：运行账本 `agent-team-board/runtime/cron/runs.json`、自动 Bug 目录与状态文件、全局面板的「定时测试结果」卡片。

#### 正常流程

##### SC-TR-01 输出截断且有失败用例时如实报告测试失败

- 对应：EXPECT-01-1。
- 前置数据：种子已计划条目 REQ-20261101-003（与失败用例文件无关，用于确认归属逻辑照常工作）；触发前无 Bug。
- 输入与入口操作：npm 替身退出码 1、输出 = 两条 `not ok`（`orphan-case.test.mjs`，无法归属）+ 超限填充 + 汇总行；重跑两轮仍失败；经 `POST /api/cron-tasks` 创建每分钟触发的任务，推进时钟 61 秒。
- 预期与观测：账本 `status=failed`、`exitCode=1`、`lint.ok=true`、`lint.error=''`、`test.ran=true`、`test.pass=null`、`test.fail=null`；`failures` 两条（名称 / 未排除 / 各重跑 2 轮）且错误信息为最后一次重跑；`rerun.rounds=2`、重跑命令恰 2 次；摘要匹配「输出过长…截断」与「保留 2 条失败用例」，不匹配「lint 失败」「测试未运行」，含「变异测试」且 `mutation` 字段存在；自动 Bug 恰 1 条、状态 submitted、标题引用第一条失败用例且不含 lint、正文含第二条用例名、不含「测试未运行」，账本 `bugIds` 关联；界面卡片摘要含截断说明、不含 lint 失败、`.cron-lint-note` 0 个、保留失败行列出两条用例、`.cron-counts` 0 个。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs",
  "method": "testTruncatedOutputWithFailures"
}
```

##### SC-TR-02 输出截断但全部通过时仍说明已截断

- 对应：EXPECT-01-2。
- 前置数据：空看板，无运行记录。
- 输入与入口操作：npm 替身退出码 0、输出 = 40 条 `ok` + 超限填充 + 汇总行；创建任务并推进时钟。
- 预期与观测：账本 `status=ok`、`exitCode=0`、`lint.ok=true`、`test.ran=true`；摘要匹配「输出过长…截断」，不匹配「lint 失败」「测试未运行」；不提 Bug；界面卡片摘要含截断说明、`.cron-lint-note` 0 个、`.cron-counts` 0 个。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs",
  "method": "testTruncatedOutputAllPass"
}
```

#### 异常流程

##### SC-TR-03 输出截断且看不到用例结果时说明无法判断

- 对应：EXPECT-01-3。
- 前置数据：空看板，触发前无 Bug。
- 输入与入口操作：npm 替身退出码 1、输出 = ESLint 风格报错 + 超限填充（保存范围内没有任何用例行与汇总行）；创建任务并推进时钟。
- 预期与观测：账本 `status=failed`、`exitCode=1`；不启动重跑；`lint.ok` 不为 `false` 且 `lint.error` 含「截断」；`test.ran=false`；摘要匹配「输出过长…截断」与「无法判断」，不匹配「lint 失败」「测试未运行」；自动 Bug 恰 1 条，正文含「截断」、不含「测试未运行」、不含「lint 错误原因：error:」；账本 `bugIds` 关联；界面卡片摘要含截断说明、`.cron-lint-note` 0 个。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs",
  "method": "testTruncatedOutputNoCaseResults"
}
```

##### 既有用例（不登记引用块，供人工核对「不变的行为」）

| 用例 | 实际文件 / 方法 | 说明 |
| --- | --- | --- |
| SC-CR-05 lint失败测试未运行并提Bug | `scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_05_lint失败测试未运行并提Bug` | 输出未截断的真正 lint 失败：仍记 lint 失败、测试未运行、提 lint 失败 Bug。本单不改 |
| SC-CR-04 / 06 / 08～15 | 同文件 | 有汇总行的失败、重跑、去重、终止路径不变 |

### EXPECT-02 「命令」页不再列出已删除的 atb pack

规格文字：前置是 REQ-20261126-001 已删除 atb pack 子命令与专用打包实现，但 scripts/lib/cli-registry.mjs 仍登记着 pack；用户打开看板「命令」模块的「全部命令」页签浏览或搜索；预期接口 /api/cli/commands 下发的目录与页面列表都不再包含 pack，搜索 pack 没有结果并给出清除入口，相邻命令（如 rebuild）不受影响。

#### 正常流程

##### SC-PK-01 命令目录不再列出已删除的pack

- 对应：EXPECT-02。
- 前置数据：空看板。
- 输入与入口操作：点击顶栏「命令」→「全部命令」页签；读取页面实际收到的 `GET /api/cli/commands` 响应；在搜索框输入 pack。
- 预期与观测：接口目录所有分组里的命令名不含 pack、含 rebuild；页面 `[data-c="pack"]` 0 个、`[data-c="rebuild"]` 可见；搜索 pack 后仍 0 个且「清除」按钮可见。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/commands/command-pack-removed-bug-20261201-003.test.mjs",
  "method": "testCommandCatalogHasNoPack"
}
```

### EXPECT-03 三个分析核验用例文件里的临时样例用例符合「测试注释带单号」规则

规格文字：前置是 BUG-20261127-006 恢复了 atb/no-missing-test-comment 的单号检查，而 11-24 至 11-25 写的样例用例没有回头改；执行 refine-autocommit-bug-20261125-001、refine-verification-req-20261124-002、case-registration-req-20261125-004 三个测试文件；预期原来因此失败的 24 条既有用例全部通过，每条用例的断言和被测行为不变，只把临时样例用例的紧邻注释改成带单号（REQ-20261008-001）。

本项在分析阶段已完成修订，24 条既有用例按「用例影响」A 表逐条定位（文件 + 方法名），修订后全部通过；不登记 `code-ref-js` 引用块的原因见「用例统计」。

#### 正常流程

- 三个文件各用例在临时项目里跑真实 ESLint（`Linter` + 仓库 `eslint.config.mjs` 的 `createConfig()`）不再被 `atb/no-missing-test-comment` 拦下，完善回执 / 登记核验 / 再次分析链路按各自原预期完成。

### EXPECT-04 SC-24 随 atb pack 删除而改写

规格文字：前置是 REQ-20261124-002 的用例 SC-24（方法 testPackedSkillContract）原本调用 atb pack 生成产物再核对技能说明，而 atb pack 已被 REQ-20261126-001 删除；执行 scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs；预期该用例不再调用 pack，改为核对仓库内随插件分发的 skills/litenvi-refine/SKILL.md，原有 5 条断言原样保留，方法名不变，用例通过。

本项在分析阶段已完成修订，用例定位：`scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` · `testPackedSkillContract`（见「用例影响」B 表）；修订后通过。

#### 正常流程

- 输入：真实 CLI 领取一次完善运行（`f_setup`，满足 `bin/` 入口）；读取仓库 `skills/litenvi-refine/SKILL.md`。
- 预期：技能说明含 `code-ref-js`、`--no-red-tests`、「护栏…不登记」口径、`skills` `commands` `hooks` 行为要求。
