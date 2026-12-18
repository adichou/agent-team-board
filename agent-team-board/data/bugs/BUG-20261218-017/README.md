# BUG-20261218-017 REQ-20261218-006 合回后主干全量测试新增 11 条稳定失败：测试替身与夹具未随栈目录改造适配

- 状态：accepted（开发轮已完成并验证；2026-12-18 上报被已确认用例保护拦下，交回分析完成修订登记，待人工移入计划后复工上报）
- 归属：REQ-20261218-006 的收口疏漏（该单已合入，补修另立本单）
- 创建：2026-12-18T08:46:33.757Z
- 来源：合回后全量测试失败，经只读诊断定因后登记
- 引入来源：REQ-20261218-006（已合入 fix-timer，提交 bfb5fc0b8 / 7109bb472 / 9749dffbb）

## 问题现象

REQ-20261218-006 合回 fix-timer 后，主干全量测试的失败数从 1 条变成 13 条。逐条单独重跑后，其中 11 条稳定失败，1 条是偶发，1 条是已知的老问题。

产品行为本身没有坏：006 的设计是让定时测试的 lint 与覆盖率步骤改走「栈目录」提供的命令，主干上的行为符合它的规格。问题出在测试一侧没有跟着改完——006 合回时适配了 48 个测试文件（分布在 `scripts/tests/ui/tasks/` 43 个、`ui/requirements/` 3 个、`bin/tasks/` 1 个、`bin/commands/` 1 个；依据提交 7109bb472 的文件清单），漏掉了另一批。

**分析轮复核（2026-12-18，工作区 atb/BUG-20261218-017，与主干 fix-timer 同一提交 c58055ceb）**：下列 11 条用例逐条单独重跑全部复现为红；范围外的 1 条已知老问题复现为红、1 条偶发单独重跑通过。三类根因与登记时描述一致，仅「第一类」条数更正为 6 条（登记时误写 5 条：1+1+3+1=6）。

## 复现步骤

1. 在 fix-timer 主干（006 合回之后，提交 c58055ceb）执行 `npm test`。
2. 对比上一轮全量测试：失败从 1 条增加到 13 条。
3. 对下列 11 个失败用例逐条单独重跑（`node --test <测试文件>`），全部稳定复现失败。

## 失败清单与根因（已逐条实测复核）

**第一类：测试替身还是旧接线（6 条，稳定失败）**

| 测试文件 | 失败用例 | 实测失败形态 |
| ---- | ---- | ---- |
| scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs | SC-BUG6-01 | 等「npm run lint」子进程出现，15 秒超时 |
| scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs | SC-BUG6-03 | 同上 |
| scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs | SC-BUG6-QA05、QA06、QA07 | 同上；QA07 的轮结果落成 failed（eslint 未被替换，轮内子进程启动失败）后断言等不到 ok |
| scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs | testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests | 同上 |

这些测试仍然替换 `npm` 命令、等 `npm run lint` 和 `npm test` 进程出现。而 006 之后，lint 步骤直接执行 `eslint .`，不再经过 npm；覆盖率步骤直接调 `node --test --experimental-test-coverage`。替身永远等不到要拦截的进程，等待超时（失败形态为 playwright 等待超时，`code: 'ERR_TEST_FAILURE'`，不是断言红灯）。

006 适配的 48 个测试文件以 `scripts/tests/ui/tasks/` 为主（43 个），这 4 个文件在 `scripts/tests/bin/tasks/` 下，恰好漏掉。

**第二类：测试夹具缺 package.json（4 条，稳定失败）**

scripts/tests/ui/requirements/req-detail-testcase.test.mjs 的 SC-CASES-TAB-06、07、08、09。实测失败形态：TAB-06 等覆盖率命令 10 秒超时（`ERR_TEST_FAILURE`）；TAB-07 断言夹具用例应真实执行失败（`ERR_ASSERTION`，实际输出为空）；TAB-08、09 读不到落盘的 coverage-report.md（`ENOENT`）。

006 新增了一道闸门：识别不出项目用什么技术栈时，判定为「不支持覆盖率」，不跑命令也不写报告。这 4 条用例的夹具项目里没有 package.json，所以识别不出栈，等命令的超时、拿到的结果为空、报告文件不存在。同目录的 case-count 测试在夹具里种了 package.json（`fs.writeFileSync(`${PROJECT_ROOT}/package.json`, …)`），是现成的参照写法。

**第三类：断言与有意的行为变更冲突（1 条，已按用户裁定修订）**

scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs 的 SC-01（覆盖率统计只计登记用例）。实测复现为红：旧断言要求「覆盖率全绿且无未覆盖新增行时显示空态提示」，而 006 之后输出里有覆盖率表时保留表格原文、不再显示空态。

006 的设计是「输出里有覆盖率表时，保留表格原文」。旧断言与该展示行为冲突：现在输出里有表时不再显示空态。这是有意的展示行为变更，但 006 的用例文档写的是「既有断言全部保持通过」，与事实不符（该表述已由本单分析轮更正）。

**不在本单范围**

- scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs：已知老问题，已发布的 litenvi-node 1.2.0 缺 `liteTimer.t_pendingCount`（实测失败形态 `liteTimer.t_pendingCount is not a function`），要等依赖发版后升级。
- scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs 的 SC-07：偶发，单独重跑通过，是对时序敏感的按钮断言，与 006 无关。偶发本身是否另行处理由人工决定。

## 期望行为

### EXPECT-01 第一类 4 个文件的替身改接栈命令（6 条用例转绿）

cron-abort-group-kill、cron-shutdown-cleanup、cron-shutdown-paths、deferred-mergeback-server-timer 四个测试文件的替身改成栈命令的接线方式，参照 `scripts/tests/ui/tasks/` 里已适配的写法（夹具 package.json 声明 `lint: 'eslint .'` 与 `test:coverage` 栈脚本，`mgr.t_defineUserCommand('eslint', …)` 回应静态检查段、`node` 替身回应覆盖率段并回落内置实现）。断言意图不变：仍旧验证进程组启动、关停收口、落账这些行为，只换「等哪个进程」的接线。6 条用例单独重跑全部转绿，同文件其余用例保持通过。

### EXPECT-02 第二类 4 条用例的夹具补 package.json（4 条用例转绿）

req-detail-testcase 的夹具项目补上 package.json，让栈识别通过、覆盖率闸门放行。TAB-06 恢复「一键生成覆盖率报告落盘留痕与重复生成跳过」，TAB-07 恢复真实归属装配下的按源码文件归属，TAB-08、09 恢复报告落盘与本单范围净新增行计算。4 条用例转绿，同文件其余用例保持通过。

复工补充（2026-12-18）：夹具补齐后 TAB-06 还剩两条旧反断言与 006 行为冲突——「报告不得含 line %/branch %/funcs %」与「不得含 all files」。2026-12-18 用户裁定（见 hold-answers.md）：承认 006 报告带覆盖率表时保留表格原文（含全量百分比列与 all files 汇总行），删除这两条旧反断言，其余断言一字不动、产品代码不改。修订记录见本单 test-cases.md SC-07，登记口径已同步 REQ-20261107-001 的用例文档。

### EXPECT-03 第三类 SC-01 按用户裁定修订断言（已在本轮完成）

承认 006 的新展示行为：全绿且有覆盖率表时报告显示表格原文、不显示空态提示。2026-12-18 用户裁定改测试断言，产品代码不动，006 的规格不修订；未采用的「改产品」方案（全绿且有表时空态与表格同显）不实施。修订已由分析轮直接完成并验证：SC-01 转绿（所在文件 6/6 通过、ESLint 0 错 0 警），修订说明见本单 test-cases.md。

### EXPECT-04 修完后主干全量测试只剩已知失败

第一、二类补修完成后，主干全量测试（`npm test`）的失败只剩 litenvi 已知缺口那一条（cron-idle-catchup-stop，等依赖发版）。

### 界面展示

不涉及界面改动：本单只改测试替身、测试夹具与既有用例断言，产品代码不动。

## 收口现状与复工要点（2026-12-18 交回分析轮）

开发轮已把 11 条验收用例全部修到转绿并实测（lint 0 错 0 警；req-detail-testcase 10/10、case-count-consistency 6/6、4 个 bin/tasks 文件逐文件全绿；工作区全量 2277 条 / 失败 34 全在已知范围）。上报被「已确认用例保护」拦下：对照第一轮认领基线，7 条已确认用例的测试正文被修改。经 `atb return-analysis` 交回分析后，这 7 条修订已按用例修订流程在本单 test-cases.md 正式登记（6 条测试适配 + 1 条用户裁定的断言修订，见其「已确认用例修订登记」表），所属条目（BUG-20261204-006、REQ-20261107-001、REQ-20261211-009）的用例文档已同步；分析轮 `refine done` 后系统以登记版把修订重留为下一轮认领的基线。

**本单没有新的红灯用例，refine done 不会自动转入计划，需要人工在看板把条目移入计划**，然后开发复工。复工要点（代码无需再改，不要再动这 7 条已修订用例的正文）：

1. 人工在看板「移入计划」（accepted → planned）。
2. 开发重新认领（`atb claim BUG-20261218-017`，沿用原工作区）。
3. 同步来源分支（fix-timer）。
4. 跑 `npm run lint` 与本单关联用例（req-detail-testcase、case-count-consistency、4 个 bin/tasks 文件）确认全绿。
5. `atb report` 上报——此时登记版用例已是基线，用例保护不会再拦。

## 已决定：第三类的修法

2026-12-18 用户决定 SC-01 **改测试断言**：承认 006 的新展示行为，全绿且有表时显示表格、不显示空态。产品代码不动，006 的规格不修订。

分析轮按此执行完毕：SC-01 的断言已改为「全绿且有表时显示表格原文、不显示空态提示」（覆盖率节保留 `# all files` 表格行，同时断言不再出现「（无未覆盖行——…）」空态文案）；空态提示只在输出里没有覆盖率表时出现，原用例没有覆盖该分支，无需保留。修订原因（用户裁定）与前后差异登记在 BUG-20261126-001 的用例文档与本单 test-cases.md，开发轮不要重复改断言。

未采用的另一种修法是改产品（全绿且有表时表格与空态提示同时显示），不实施。
