# 设计 — BUG-20261217-013 全量测试失败被记成通过：npm 项目按 TAP 失败清单判通过、不看退出码，pretest lint 失败时清单为空

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261212-010（并发开发合回后由 ATB 启动全量测试并记录真实结果，单号经 `atb show` 核验存在，状态 done）。它引入了合回后自动发起全量测试和留痕的流程，以及「首轮失败后只重跑失败用例」的重跑核心。REQ-20261215-002（ATB 支持 Swift 技术栈优化，状态 merged）之后把 Swift 分支改成了按真实退出码留痕，npm 分支没有一起改。

## 根因分析

**位置**：`scripts/lib/batch.mjs` `f_runRoundFullTest` 内（dev 基线约第 1702 行）：

```js
const passed = cmd.command === 'npm' ? !failures.length : r.status === 0;
```

**成因**：npm 项目的整轮结论只看「解析出的 TAP 失败用例数是不是 0」，不看 `npm test` 的退出码。这次的失败发生在 `pretest`（lint）阶段，测试进程根本没启动，没有任何 TAP 输出，`failures` 是空数组，于是被判定为通过。这和日志（`Command failed: npm test`，耗时 0.6 秒）以及账本（`passed`）完全对得上。

紧挨着的上一段注释写的是「清单为空或全都没有文件位置时不发起（重跑），按首轮失败留痕」，而这一行代码却把「清单为空」判成通过——注释与代码自相矛盾，代码是错的一侧。下一段注释（「swift 命令的输出不解析 TAP，按真实退出码留痕（REQ-20261215-002：失败不得凭无失败用例清单伪装成通过）」）写明了已确认的原则，只是当时只落在了 Swift 分支；npm 分支是当时漏改，属于与同函数内已确认原则不一致，按注释口径修正即可，不改变任何已确认规格。

**连带的第二个问题**：留痕校验（`i_loopFulltest`）拿「申报结果」和账本里的 `fulltestRun.status` 比较。账本错了以后，申报失败一定被拒，错误的「通过」没有办法纠正，只能重跑。这一层校验逻辑本身没有错——账本判定修正后即为真实结果，`--result fail` 自然放行，本单不改校验逻辑。

**上下文调用链核查（四道检查步骤四，其他使用点无同类问题）**：`i_parseTapFailures` 的调用方里还有三处对 `npm test` 结果下结论，逐一核查：

| 使用点 | 位置 | 结论 |
| --- | --- | --- |
| 发版侧 main 全量测试 | `scripts/lib/build-main-test.mjs`（`test.status !== 0` 分支） | 无此问题：退出码非 0 且解析不出失败清单时直接 `status: 'failed'`，只有解析出失败清单才重跑、重跑全过才按通过收尾 |
| 发布流程 dev 全量测试步骤 | `scripts/lib/build-publish.mjs` `f_devTestStep` | 无此问题：`if (!failures.length) throw new i_AtbError('dev 全量测试失败…')`，按失败抛错 |
| 定时任务全量测试 | `scripts/lib/cron-tasks.mjs` | 无此问题：`code !== 0` 且无 TAP 汇总行时走「lint 失败，测试未运行」路径，运行按失败收尾 |

也就是说「失败不得凭空清单伪装成通过」的原则在发版、发布、定时任务三条通路都已落实，唯独开发合回通路（`batch.mjs`）漏改。本单只修这一处，不扩大范围。

## 方案

**实施记录（2026-12-17，dev-4）**：按上述口径落改——`scripts/lib/batch.mjs` `f_runRoundFullTest` 的判定行改为 `cmd.command === 'npm' ? Boolean(rerun && !failures.length) : r.status === 0`，其上注释同步改写（npm 分支只有「发起过失败用例重跑且重跑后清单清空」才按通过留痕，其余非 0 退出一律按失败留痕；swift 分支与退出码 0 早退分支不动）。无新增用例（两条登记红灯用例已在分析轮落盘），用例文档不变。

**修复口径（本单唯一改动点，`scripts/lib/batch.mjs` `f_runRoundFullTest` 的 npm 分支）**：

- npm 项目首轮退出码 0 → 按通过留痕（既有早退分支，不动）。
- 首轮退出码非 0：只有「发起了失败用例重跑（首轮解析出带文件位置的 TAP 失败清单）且重跑后清单清空（全部转通过）」才按通过留痕；其余非 0 退出——包括解析不出任何失败用例（pretest 失败）、解析出失败但都取不到文件位置、重跑后仍有失败、重跑预算耗尽——一律按失败留痕，`reason` 保留「命令 退出码 N」。
- 判定改为 `Boolean(rerun && !failures.length)`（npm 分支）：`rerun` 非空即代表首轮确实解析出过失败清单并发起了重跑，`failures` 经重跑核心就地清空代表全部转通过。Swift 分支（`r.status === 0`）不动。
- notice（`f_fulltestNotice`）、留痕视图、申报校验都不改：失败状态命中既有的「真实失败」文案与 `--result fail` 放行路径。

**开源选型（REQ-20260909-015）**：本单为单一判定条件修正，无自研算法新增，不引入任何开源库，不创建 licenses.md。

**测试装配（与开发交接）**：

- 红灯用例：`scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs`，两条登记用例（SC-01 → EXPECT-01、SC-02 → EXPECT-02）在未修复的代码上断言失败留痕，当前为真实断言红灯（分析轮已实跑验证）。
- 装配方式与 `dev-loop-fulltest-bug-20261212-010.test.mjs` 同型：litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git + lite-process）搭 Git 世界，npm 命令经 `mgr.t_defineUserCommand` 打桩（npm test 返回 pretest lint 失败形状：带 pretest/eslint 标题行与 `✖ 1 problem` 输出、无任何 TAP 行，退出码 1）；业务经 mock agent 走真实 atb CLI（bin 分区入口）。
- 开发验证命令（在条目工作区根执行）：
  - `npm run lint`（ESLint 0 错误 0 警告，不新增禁用项）
  - `node --test scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs`（本单两条用例转绿）
  - 回归护栏：`node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs`（重跑转通过仍按通过留痕的既有口径，EXPECT-03）
- 依赖版本：litenvi-node 1.2.0、atb-eslint-plugin 1.2.0（npm 精确版本，清单已声明）。

## 风险与边界

- 判定收紧只影响「退出码非 0」的轮次；退出码 0 的通过路径与 Swift 通路行为不变，不触及合回、认领、上报等其他流程。
- 「解析出失败用例但都取不到文件位置」此前已按失败留痕（清单非空），本单口径不变。
- 重跑预算耗尽（`budgetExhausted`）时清单必然仍有残留，按失败留痕，与重跑核心的「未取得结果按仍失败处理」口径一致。
- 定时任务、发版侧 main 全量测试、发布 dev 步骤不属本单改动面（核查结论见上文调用链核查表）。
