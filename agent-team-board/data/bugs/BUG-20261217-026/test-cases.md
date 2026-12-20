# 测试用例 — BUG-20261217-026 看板验证子进程继承了 ATB_DIR 环境变量，带 ATB_DIR 上报时合回前验证误报关联用例失败

## 用例统计

- 总数：2 条（登记的红灯用例。第二轮分析——本单因用例有误经 `atb return-analysis` 交回——修订 SC-01 预期 4 后，两例在开发修复已在现场的工作区实跑为绿；修复前的红灯证据见各用例的红灯记录）。
- 预期行为与用例对应：
  - EXPECT-01 同步入口（CLI report / loop mergeback）的验证子进程不继承 ATB_DIR —— SC-01，1 条（`scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs` / `testSyncVerifyEnvDropsAtbDir`）。
  - EXPECT-02 异步入口（看板面板确认并继续 / 定时补做）同样不继承 ATB_DIR —— SC-02，1 条（`scripts/tests/bin/tasks/mergeback-env-atbdir-async-bug-20261217-026.test.mjs` / `testAsyncVerifyEnvDropsAtbDir`）。
  - EXPECT-03 不带 ATB_DIR 时行为不变 —— 豁免专用用例：SC-01 / SC-02 断言的就是「验证子进程环境不含 ATB_DIR 键」，与外层是否设置该变量无关（清理一个不存在的键无副作用），两条用例同时覆盖不带变量的形态。
- 用例影响及变更说明（首轮新增 2 个测试文件；第二轮分析修订 SC-01 一处断言，已确认用例的修订）：
  - 新增：上述两个文件，覆盖同步（spawnSync）与异步（spawn）两个执行面的环境组装（被测修改点：scripts/lib/worktree-verification.mjs 两处命令组装，紧邻既有 `delete env.NODE_TEST_CONTEXT` 各加 `delete env.ATB_DIR`）。
  - 观测口径：子进程环境从 litenvi 的 spawn 账本（`call.options`，含 `env` / `cwd`）独立观测，不读生产源码、不替换业务函数；npm / node 经命令钩子（t_onRun）按调用形态分流，验证类调用返回受控结果，CLI 本体与守卫钩子的 node 调用回落内置真实执行。
  - 第二轮修订（2026-12-18，因上一轮用例有误交回分析）：用例 SC-01（scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs / `testSyncVerifyEnvDropsAtbDir`）——预期 4 的期望末项从「工作区绝对路径（`path.join(worktree.path, f_CASE_REL)`）」改为「登记的相对路径（`f_CASE_REL`，即 `tests/sample.test.mjs`）」，方法级注释「预期」同步修正；其余断言（预期 1、2、3 与 cwd 两条）不动。
  - 修订原因：上一轮把登记用例命令里的测试文件路径写成了绝对路径，与真实行为不符。真实行为的代码依据（scripts/lib/worktree-verification.mjs）：`i_closeoutCases` 收集登记引用时，以 code-ref JSON 里的 `path` 原样作为 files 映射的键（第 68 行；第 58 行的 `path.resolve(root, ref.path)` 绝对路径只用于越界核对，不作键）；`i_runCloseoutChecks` 组装命令时把该键原样作为 `node --test` 的末位实参（第 230-232 行，异步版同形，第 304 行）；`i_closeoutCommand` 以 `cwd: root`（受检工作区）执行（第 187 行）——登记路径按相对工作区传入即可正确解析，无需绝对路径。
  - 未暴露原因：上一轮的红灯断言（预期 2）位于预期 4 之前，红灯未转绿时预期 4 从未执行到；开发修复使预期 2 转绿后，预期 4 才首次执行并失败，暴露写错。
- 执行命令（实现修复后逐条跑绿）：
  - `node --test scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs`
  - `node --test scripts/tests/bin/tasks/mergeback-env-atbdir-async-bug-20261217-026.test.mjs`
  - lint：`npm run lint`（当前 0 错 0 警；新文件已通过 lint）

## 场景登记

- SCEN-01 带 ATB_DIR 的环境里 AI 在独立工作区上报（CLI 同步合回前验证），验证子进程不再继承 ATB_DIR，登记关联用例按夹具世界正常执行、不再误报失败（对应：EXPECT-01 SC-01）。
- SCEN-02 看板面板「确认并继续」重试合回（服务端后台异步验证），即使服务进程环境带了 ATB_DIR，验证子进程同样不继承（对应：EXPECT-02 SC-02）。
- SCEN-03 不带 ATB_DIR 的常规合回（面板正常重试、主仓目录常规上报）行为不变——由 SC-01 / SC-02 的同一断言覆盖（断言「子进程环境不含 ATB_DIR 键」，与外层是否设置无关），不单设用例（对应：EXPECT-01 SC-01；EXPECT-02 SC-02）。
- SCEN-04 定时任务空闲补做的合回（`i_retryDeferredMergeBack` → `i_mergeBackAsync`）与确认并继续走同一异步执行面（同一对函数、同一组装点），SC-02 已覆盖该组装点，不再单设用例（对应：EXPECT-02 SC-02）。

## 具体用例

### EXPECT-01 同步入口（CLI report / loop mergeback）的验证子进程不继承 ATB_DIR

#### 正常流程

##### SC-01 带ATB_DIR上报时同步验证子进程环境不含ATB_DIR

- 对应预期行为：EXPECT-01（SCEN-01）。
- 前置数据：内存 Git 世界独立项目（dev 基线 + 1 条已计划条目，清单带 lint 脚本）；mock agent 宿主环境带 `ATB_DIR=<夹具板根>` 与 `NODE_TEST_CONTEXT=fixture-value`（对应真实场景「AI 在独立工作区带着 ATB_DIR 执行 report」）；工作区里登记一条 code-ref-js 样例用例。
- 真实入口操作：`loop next` → `claim` → 写实现与登记用例 → `report` → `run receipt` → `loop mergeback`（串行合回子代理，合回前验证在其内经 `i_closeoutCommand` → `spawnSync` 同步执行）。
- 明确预期：
  1. 基线：合回真实完成（条目已合回、dev 前进）；合回前验证恰两条同步子进程（`npm run lint` + `node --test --test-name-pattern`）在工作区执行。
  2. **红灯断言**：两条子进程的环境都不含 `ATB_DIR` 键（修复前原样继承到夹具板根）。
  3. 环境仍继承其他变量（`PATH` 非空）；`NODE_TEST_CONTEXT` 保持既有清理口径（被删除）。
  4. 验证命令参数与执行目录不变（`npm run lint`；`node --test --test-name-pattern '^(?:验证探针)$' tests/sample.test.mjs`——登记路径按 code-ref 原样相对工作区传入，cwd 已是受检工作区）。
- 独立观测：litenvi spawn 账本（`child.t_calls()` 过滤同步形态——`options` 带 `encoding` 键——且 `cwd` 为工作区）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs",
  "method": "testSyncVerifyEnvDropsAtbDir"
}
```

- 红灯与当前状态记录：本轮修订后的用例在现场（含修复）为绿（2026-12-18 实跑 `node --test scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs` 1/1 通过）；修复前的红灯证据见上一轮分析记录（预期 2 断言失败原文：「npm 验证子进程环境不应继承 ATB_DIR，实际 "<夹具板根路径>"」——同步组装点 `i_closeoutCommand` 的 `{ ...process.env }` 原样继承了宿主环境注入的 ATB_DIR）。上一轮红灯未转绿时，位于红灯断言之后的预期 4 从未执行到，故当时写错的绝对路径期望未暴露；本轮修订后完整跑通。本轮红灯有效性只读核对：测试文件里预期 2 的断言文本（`!('ATB_DIR' in call.options.env)` 与「不应继承 ATB_DIR」诊断）原样在案，且本轮未改动 scripts/lib/worktree-verification.mjs（修复原样保留）。

#### 异常流程

豁免专用用例：同步面的失败恢复（合回前验证失败挂起确认）由既有用例族覆盖（BUG-20261128-005 等），本单不改变失败路径行为，不重复登记。

### EXPECT-02 异步入口（看板面板确认并继续 / 定时补做）同样不继承 ATB_DIR

#### 正常流程

##### SC-02 确认并继续重试合回时异步验证子进程环境不含ATB_DIR

- 对应预期行为：EXPECT-02（SCEN-02、SCEN-04）。
- 前置数据：真实 `atb serve` 起服务（不开浏览器页面）的内存 Git 世界独立项目（清单带 lint 脚本 + 1 条已计划条目）；测试进程环境注入 `ATB_DIR=<夹具板根>`（本装配形态下服务进程的 process.env 与测试进程环境同源共享，用例结束恢复原值）；工作区登记一条 code-ref-js 样例用例。
- 真实入口操作：mock agent `claim` → 写实现与登记用例 → `report`（首轮 lint 装配为失败，收口真实挂起「待人工确认提交」）→ `GET /api/confirms/<ID>` 取内容指纹 → 放行 lint → `POST /api/confirms/<ID>/continue`（人工「确认并继续」的真实接口操作，服务端后台经 `f_closeoutCommandAsync` → `spawn` 异步执行合回前验证与合回后复验）。
- 明确预期：
  1. 基线：确认任务落 done、工作区记录删除、dev 前进且包含本单改动；后台验证子进程（`npm run lint` 与 `node --test --test-name-pattern`）在工作区 / dev 检出执行。
  2. **红灯断言**：这些子进程的环境都不含 `ATB_DIR` 键（修复前继承服务进程环境里的 ATB_DIR）。
  3. 环境仍继承其他变量（`PATH` 非空）；外层不带的 `NODE_TEST_CONTEXT` 不被凭空补进。
- 独立观测：litenvi spawn 账本（`child.t_calls()` 过滤异步形态——`options` 不带 `encoding` 键——且命令为合回验证的 `npm run lint` / `node --test --test-name-pattern`）；确认任务状态经 `GET /api/confirms/<ID>/task` 轮询。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/mergeback-env-atbdir-async-bug-20261217-026.test.mjs",
  "method": "testAsyncVerifyEnvDropsAtbDir"
}
```

- 当前红灯记录（2026-12-18 实跑）：红在预期 2 的断言「npm 后台验证子进程环境不应继承 ATB_DIR，实际 "<夹具板根路径>"」——异步组装点 `f_closeoutCommandAsync` 的 `{ ...process.env }` 原样继承了服务进程环境里的 ATB_DIR；预期 1 / 3 的断言均通过（确认任务 done、合回真实落地、PATH 继承）。
- 第二轮复查（2026-12-18）：红灯断言（预期 2）之后的全部断言逐条核对——预期 3 的 PATH / NODE_TEST_CONTEXT 断言与「合回前验证应有一条子进程在工作区执行」的 cwd 断言均与真实行为一致（`f_closeoutCommandAsync` 以 `cwd: root` 执行，root 即工作区路径，scripts/lib/worktree-verification.mjs 第 263 行），无同类「写错而未暴露」的预期；本例断言未改动。

#### 异常流程

豁免专用用例：确认并继续的失败分支（合回重试再失败保持挂起）由既有用例（BUG-20261210-001 等）覆盖，本单不改变失败路径行为，不重复登记。

## 既有用例反查（影响说明留档）

被改动入口是 scripts/lib/worktree-verification.mjs 的 `i_closeoutCommand`（同步）与 `f_closeoutCommandAsync`（异步）两处环境组装。按入口反查全部调用它的测试文件（检索合回前验证 / 合回后复验 / 依赖安装的触达痕迹），逐个判断：

| 测试文件（scripts/tests/ 下） | 触达路径 | 是否受影响 | 核查依据 |
| --- | --- | --- | --- |
| bin/agent/worktree-reverify-bug-20261129-008.test.mjs | report 收口合回前后验证（lint + node --test） | 否 | 外层环境不带 ATB_DIR；`delete env.ATB_DIR` 对不存在的键无副作用；该用例断言复验行为与工作区记录，不断言 env 内容 |
| bin/agent/dev-closeout.test.mjs、bin/agent/report-closeout.test.mjs | report 收口合回链 | 否 | 同上；断言状态流转与提交留痕，不涉及 env |
| bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs | 合回验证失败原因文案 | 否 | 失败原因构造（`i_closeoutFailure`）不在本单修改点 |
| bin/agent/worktree-deps-link-bug-20261212-011.test.mjs、bin/agent/worktree-lifecycle-req-20261125-005.test.mjs、bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs、bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs、bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs、bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs、bin/agent/delete-worktree-req-20261126-005.test.mjs | 认领建工作区 / 清理 / 合回生命周期（依赖安装经 `i_closeoutCommand`） | 否 | 外层不带 ATB_DIR，组装结果不变；断言面向目录、提交与记录 |
| bin/agent/baseline-*.test.mjs（presync / rebuild / rebuild-paths / stale-entries）、bin/agent/requeue-baseline-bug-20261128-007.test.mjs、bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs、bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs | 上报基线 / 归因（收口链上游） | 否 | 不触达验证命令组装；即使触达，env 组装无外层变量可继承 |
| bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs、dev-loop-fulltest-bug-20261212-010.test.mjs、dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs、dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs、dev-loop-rerun-pass-bug-req-20261215-001.test.mjs | loop mergeback 合回前验证 + 全量测试重跑（spawn 账本断言「参数 / 工作目录 / detached」） | 否 | 账本断言面向 argv / cwd / detached，不断言 env；外层不带 ATB_DIR |
| bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs | 合回失败重跑链 | 否 | 同上 |
| bin/tasks/swift-filter-bug-20261215-015.test.mjs、bin/tasks/swift-manifest-bug-20261215-017.test.mjs、bin/tasks/swift-mode-routing-req-20261216-012.test.mjs、bin/tasks/swift-stack-req-20261215-002.test.mjs | swift 范围命令经 `i_closeoutCommand` / `f_closeoutCommandAsync` | 否 | 断言过滤实参与路由形态，不断言 env；外层不带 ATB_DIR |
| bin/tasks/ts-closeout-req-20261216-009.test.mjs | TypeScript 用例合回验证 | 否 | 同一组装点、同上依据 |
| bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs | cron 空闲补做合回（异步面） | 否 | 外层环境仅显式设 ATB_CRON_TICK_MS，不带 ATB_DIR |
| bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs、bin/tasks/case-registration-req-20261125-004.test.mjs、bin/tasks/report-* / receipt-* / confirm-* 收口族 | 收口合回验证（lint / 登记用例） | 否 | 外层不带 ATB_DIR；断言不涉及 env 内容 |
| ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs、ui/tasks/deferred-mergeback-async-bug-20261210-001.test.mjs、ui/tasks/confirm-closeout-reason-bug-20261128-005.test.mjs、ui/tasks/closeout-timeout-bug-20261213-004.test.mjs、ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs、ui/requirements/worktree-reverify-bug-20261129-008.test.mjs 等 UI 合回验证用例 | 页面触发确认并继续 / 复验（异步面） | 否 | 共享装配 lite-board.mjs 明确「不设 ATB_DIR」（其行内注释即本单 board 根解析语义的既有口径）；断言面向页面回显 / 任务状态 |
| ui/tasks/test-runner-selection-req-20261203-001.test.mjs、ui/requirements/req-detail-testcase.test.mjs、ui/requirements/analysis-test-result-req-20261124-007.test.mjs 等 | 运行器选择 / 用例展示（收口验证上游） | 否 | 不触达本单组装点 |

核查方法：`grep -rln "worktree-verification" scripts/tests/`（文案提及）与 `grep -rln "closeoutCommand|runCloseoutChecks|closeoutCases|closeoutFailure|deletedCaseFiles|closeoutReport" scripts/tests/`（导出触达）取并集，再按「是否真实触发合回前/后验证或依赖安装」逐个归类；未触达组装点的文件不逐条展开。结论：**没有既有用例的外层环境带 ATB_DIR（全仓测试体系仅本单两个新文件注入），删除一个不存在的键不改变任何组装结果，且既有用例均不断言子进程 env 内容——全部不受影响，无需修订。** 实证：两个新用例单跑之外，另单跑 worktree-reverify-bug-20261129-008 与 dev-loop-fulltest-rerun-req-20261214-007（最贴近修改点的两条）回归通过（见条目报告）。

## 未覆盖范围

- 真实操作系统进程里 `ATB_DIR` 的端到端泄漏（真实 spawnSync/spawn 的子进程环境）：测试世界经 litenvi 门面装配，命令替身返回受控结果，不声称实际执行了真实 Node 测试进程；真实形态的复现与修复验证见 2026-12-17 REQ-20261212-004 收口实测（登记描述引用）。
- `i_dataDirFrom` 短路本身的行为：本单不改该函数（design.md「不改的部分与理由」），不为其登记用例。
