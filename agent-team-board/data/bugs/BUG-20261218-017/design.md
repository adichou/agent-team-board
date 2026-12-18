# 设计 — BUG-20261218-017 REQ-20261218-006 合回后主干全量测试新增 11 条稳定失败：测试替身与夹具未随栈目录改造适配

> 分析轮（2026-12-18，run-20261218-170552-359a）补全根因分析与方案；人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261218-006（已合入 fix-timer，提交 bfb5fc0b8 / 7109bb472 / 9749dffbb）。该单把 lint 与覆盖率步骤改为走栈目录命令，并适配了 48 个测试文件（提交 7109bb472：`ui/tasks/` 43 个、`ui/requirements/` 3 个、`bin/tasks/` 1 个、`bin/commands/` 1 个），但漏掉 `scripts/tests/bin/tasks/` 下 4 个 cron/合回相关文件与 `req-detail-testcase` 的夹具；另有一条断言（case-count-consistency SC-01）与其有意的展示行为变更冲突。失败清单与根因见 README.md。

## 根因分析（已逐条实测复核）

复核现场：工作区 `atb/BUG-20261218-017`，与主干 fix-timer 同一提交 c58055ceb（claim 时检出），依赖经 `npm ci` 装配（litenvi-node 1.2.0）。11 条用例逐条单独重跑全部复现为红，失败形态与根因逐条对上，与登记描述一致（仅第一类条数由误写的 5 条更正为 6 条）。

**第一类（6 条）——替身仍是旧 npm 接线，等不到新形态进程**。006 把定时测试的静态检查段改为直接执行 `eslint .`（清单声明 lint 脚本时）、覆盖率段改为直接调 `node --test --experimental-test-coverage`，不再经 npm。这 4 个文件的替身仍用 `mgr.t_defineUserCommand('npm', …)` 拦 `npm run lint` / `npm test`，要拦的进程永远不会出现：5 条用例（SC-BUG6-01、SC-BUG6-03、QA05、QA06、deferred-mergeback）等首段子进程出现，15 秒超时；QA07 无运行中定时测试，本应落账一轮通过，但轮内 `eslint` 未被替换导致子进程启动失败、轮结果落成 failed，断言等不到 ok 同样超时。失败形态都是 playwright 等待超时（`code: 'ERR_TEST_FAILURE'`）。

调用链反查（步骤四）：`scripts/tests/bin/tasks/` 下另有十余个文件也定义 npm 替身（dev-loop-fulltest、dep-debug、case-registration 等），它们**不受影响、保持通过**——这些用例的被测入口（开发收口、依赖调试、用例登记等）在 006 之后仍走 npm 命令，替身与新接线一致；只有被测入口是「定时测试覆盖率轮」的 4 个文件需要改接栈命令。全量失败清单（13 条）与「11 稳定 + 1 偶发 + 1 已知」的拆分也与此对上，没有发现清单之外的受影响用例。

**第二类（4 条）——夹具缺 package.json，被 006 的栈识别闸门挡住**。006 后识别不出技术栈即判「不支持覆盖率」，不跑命令、不写报告。req-detail-testcase 的 `f_seedFixture` 只种了测试源文件（demo/rule/java/swift），没有 package.json：TAB-06 等覆盖率命令超时（`ERR_TEST_FAILURE`），TAB-07 的真实归属装配里夹具用例没有被执行（`ERR_ASSERTION`，TAP 汇总为空），TAB-08、09 读不到落盘的 coverage-report.md（`ENOENT`）。同目录 case-count-consistency 的每个用例都在 seed 里写 `${PROJECT_ROOT}/package.json`，是现成参照。

**第三类（1 条）——SC-01 旧断言与 006 的有意展示行为变更冲突**。006 设计「输出里有覆盖率表时保留表格原文」；SC-01 旧断言要求「全绿且无未覆盖新增行时显示空态文案（（无未覆盖行——本单新增行均已覆盖或无本单新增行））」，输出带表后空态不再出现，断言失败。006 用例文档处置表里「既有断言全部保持通过」的说法与事实不符（本单分析轮已更正该表述）。2026-12-18 用户裁定改测试断言：承认新展示行为，产品代码不动、006 规格不修订；分析轮已直接修订该断言并验证（SC-01 转绿，所在文件 6/6 通过，ESLint 0 错 0 警），详见 test-cases.md 的修订说明。

## 方案

**第一、二类属「测试适配」，不是「用例修订」**：断言意图与强度全部不变，只改替身接线与夹具数据。开发轮按下列要点执行：

1. 第一类 4 个文件（cron-abort-group-kill、cron-shutdown-cleanup、cron-shutdown-paths、deferred-mergeback-server-timer）：参照 006 已适配的写法（范例：`scripts/tests/ui/tasks/cron-stage-run-req-20261204-001.test.mjs` 的 `f_setupStackCommand` 与 `scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs`）——夹具 package.json 声明 `scripts: { lint: 'eslint .', test:coverage: 'node --test --experimental-test-coverage …' }`；`mgr.t_defineUserCommand('eslint', …)` 回应静态检查段（挂起/放行/输出按各用例原语义）；`node` 替身回应覆盖率段并回落内置 node 实现（CLI 直拉 `atb.mjs` 的调用不进替身）；把「等 `npm run lint` 子进程」的断言与账本过滤改成栈命令形态。QA05/QA06/QA07 的信号收口、落账断言语义不动。注意 deferred-mergeback 用例的挂起段语义按原用例对应到新分段（原「npm test 挂起」对应现「覆盖率测试段挂起」）。
2. 第二类：给 req-detail-testcase 的夹具项目补 package.json（照 case-count-consistency 的 seed 写法）。TAB-07 的真实归属装配（临时目录 f_ATTR_ROOT）同样补 package.json 或复用真实仓库根已有的清单，以栈识别通过为准；补的方式不得改变该用例要验证的归属逻辑。复工补充（2026-12-18 用户裁定）：TAB-06 夹具补齐后仍剩两条旧反断言（「不含 line %/branch %/funcs % 列」「不含 all files 行」）与 006「报告带覆盖率表时保留表格原文」冲突，按裁定删除这两条反断言、其余断言不动——属已确认用例的修订，修订原因与前后差异见本单 test-cases.md SC-07；TAB-07～09 仍是纯夹具适配。
3. 第三类 SC-01 断言已由分析轮修订完毕，开发轮**不要重复改断言**，只按常规跑绿复核。
4. 验收方式：逐文件 `node --test <文件>` 转绿且同文件其余用例保持通过；随后主干 `npm test` 只剩 litenvi 已知失败一条（EXPECT-04）。lint 用 `npm run lint` 或对涉改文件 `npx eslint <文件> --max-warnings 0`（0 错 0 警）。项目已引入 litenvi-node（v2），开发按本单关联用例跑，不必全量；最终以 report 后系统口径为准。

**开源选型（REQ-20260909-015）**：本单只调整既有测试的替身与夹具，不引入任何新依赖，不创建 licenses.md。

## 风险与边界

- 本单不改产品代码：SC-01 与 TAB-06 涉及的展示行为以 006 规格为准，用户已裁定不改产品、不修订 006 规格（SC-01 改断言由分析轮完成；TAB-06 删两条旧反断言由 2026-12-18 复工轮按裁定完成）。
- 替身改接时不要扩大改动面：保持各用例原有的挂起闸门、信号观测与落账断言语义，只换命令形态；不通过放宽或删除断言换取通过。
- litenvi 已知缺口（cron-idle-catchup-stop 的 `liteTimer.t_pendingCount`）与 retire SC-07 偶发不在本单范围，登记见 test-cases.md「未覆盖范围」；全量测试 EXPECT-04 的判定口径是「只剩已知失败那一条」，不要求它转绿。
- 分析轮已把工作区 node_modules 装好（npm ci），开发复工直接可用；工作区分支 `atb/BUG-20261218-017`。

## 收口现状（2026-12-18 交回分析轮）

开发轮完成全部补修并实测：11/11 转绿、lint 0 错 0 警、全量失败只剩已知范围（BUG-20261218-018 的 31 条、litenvi `t_pendingCount` 1 条、retire-batch-settings 偶发 1 条）。上报被已确认用例保护拦下（对照第一轮认领基线 7 条已确认用例正文被修改），交回分析后已按用例修订流程正式登记：6 条测试适配（替身改接栈命令 / 装配补种 package.json，断言不动）+ 1 条用户裁定的断言修订（TAB-06 删两条旧反断言），逐条见 test-cases.md 的修订登记与各 SC 块；所属条目（BUG-20261204-006、REQ-20261107-001、REQ-20261211-009）用例文档已同步。本单无新红灯用例，refine done 不自动转计划——**需人工移入计划后开发复工上报**；复工只做重新认领、同步主干、lint 与关联用例复跑、上报，代码无需再改，也不要再动这 7 条已修订用例的正文（登记版即下一轮认领基线）。改动现场：停放提交 fc5166b75（书签 atb/parked/BUG-20261218-017）+ 4 个 bin/tasks 文件改接在更早停放提交 78c584638，工作树 clean。

## 复工收口记录（2026-12-18 复工上报轮）

停放现场完好（case-count SC-01 断言修订在 5f9b930d8、4 个 bin/tasks 替身改接与 req-detail 夹具在 78c584638、TAB-06 反断言删除在 fc5166b75、分析轮修订登记在 7e64f384d，另有 BUG-20261204-006 / REQ-20261107-001 / REQ-20261211-009 三个用例文档的未提交同步改动）。等待 BUG-20261218-018 实施互斥释放后重新认领（owner zcode-bug17-rework），认领时系统自动把 fix-timer 合入工作分支（合并提交 99dc833ec，仅 2 条纯文档提交领先，无冲突）。本轮未改任何测试与产品代码，7 条已修订用例正文一字未动。复跑验证全部通过：`npm run lint` 0 错 0 警；11 条验收用例全绿——req-detail-testcase 10/10（SC-07～SC-10 随文件）、case-count-consistency 6/6（SC-11 随文件）、scripts/tests/bin/tasks/ 4 个文件逐文件全绿（1+1+3+1，SC-01～SC-06）；关联回归抽样 REQ-20261218-006 改过的 scripts/tests/ui/tasks/ 6 个 cron 测试文件 44/44 全过（cron-stage-run 6、cron-rerun-paths 4、cron-two-step-order 3、cron-coverage-duration 16、cron-run-now 10、cron-stage-verdict 5）。已知范围外失败与本轮无关：cron-idle-catchup-stop（litenvi 缺口 UC-01）、retire-batch-settings SC-07（偶发 UC-02）。
