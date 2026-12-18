# 设计 — BUG-20261218-012 合回后全量测试在 pretest lint 阶段失败时被记为通过

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261212-010（单号经 `atb show` 核验真实存在，状态 done）。它引入了「合回完成后 ATB 自动发起全量测试并按结果留痕」的流程，留痕 reason 从一开始只有「命令 退出码 N」一级信息、notice 只有「真实失败 / 真实通过」两态——「测试没执行过的失败轮」与「跑过且有红灯的失败轮」无法区分的缺口由此引入。判定被记成 passed 的那半个问题已由 BUG-20261217-013（状态 done）修复；本单承接余下的留痕可读性缺口。

## 根因分析

**结论**：现场两次误判不是仓库代码的判定错误——判定已在 BUG-20261217-013 修好——而是**旧发布版构建在执行判定**；此外留痕本身缺「测试未执行」标记，是本单要修的第三个事实。

**证据链（分析轮逐条核实，2026-12-18）**：

1. **修复时间线**：BUG-20261217-013 的修复提交 3fc2f33d8 于 2026-12-17 07:58:20（+0800）落在 fix-timer（`git log` 核实，`f_runRoundFullTest` npm 分支判定改为 `Boolean(rerun && !failures.length)`）。而两次误判的全量测试分别结束于 2026-12-18 07:40 与 10:27（+0800，日志文件名为 UTC 结束时刻）——都在修复落库之后 24 小时以上。
2. **仓库当前代码行为正确**：登记用例 `dev-loop-fulltest-pretest-fail-bug-20261217-013`（SC-01 断言 failed + reason 退出码、SC-02 断言 notice 真实失败）在条目工作区实跑 2/2 绿；若 fix-timer 代码仍会误判，这两条不可能为绿。
3. **执行构建是旧发布版**：调度提示词（`scripts/lib/batch.mjs` 批次说明，`i_loopPrompt` 生成）写明「在项目根执行 `atb loop mergeback`」——裸 `atb` 经 PATH 解析。本机 `/usr/local/bin/atb` 是符号链接 → `/usr/local/lib/node_modules/agent-team-board`（npm 全局安装，目录时间 2026-12-15 08:21，版本 2.0.1）。该构建里同名函数仍是修复前旧逻辑：

   ```js
   const passed = !failures.length; // 重跑转通过后清单为空：整轮按通过处理
   ```

   pretest 失败时解析不出 TAP 失败用例（`failures` 为空数组），旧逻辑直接判通过——与两次现场「status 为 passed + notice 真实通过 + 日志无 TAP」完全吻合。项目根 `node_modules/.bin` 下没有 atb，PATH 不会被遮蔽。
4. **无一致性校验**：loop 命令执行时不核对「命令所在构建」与「仓库当前代码」是否一致，旧构建可以一直执行下去——该通道已单独登记为 BUG-20261218-013（受管项目的服务进程与 atb 命令行可以来自不同构建且无一致性校验），本单不重复修，按四道检查步骤四的口径写明「单独登记」。

**上下文调用链核查（四道检查步骤四，留痕缺口的其他使用点）**：全量测试结果「有没有跑测试」这一信息，各通路现状逐一核对：

| 使用点 | 位置 | 现状 |
| --- | --- | --- |
| 开发合回后全量测试 | `scripts/lib/batch.mjs` `f_runRoundFullTest` / `f_fulltestNotice` / `f_writeFullTestLog` | 缺口所在：失败留痕 reason 只有「npm test 退出码 1」，notice 只有「真实失败」，日志头只有命令 / 时间 / 提交 / 目录——三处都不说明测试没执行。本单修这里 |
| 定时任务全量测试 | `scripts/lib/cron-tasks.mjs` | 已有专门路径：非 0 且无 TAP 汇总时记「lint 失败，测试未运行：…」，正确，不动 |
| 发版侧 main 全量测试 | `scripts/lib/build-main-test.mjs` | 非 0 且无失败清单直接记 failed（README 原「影响面」一节点名此处，核查后确认判定正确，无需改动；`f_tapSummary` 为空只影响展示计数） |
| 发布流程 dev 全量测试步骤 | `scripts/lib/build-publish.mjs` | 无失败清单时按失败抛错，正确，不动 |

## 方案

**修复口径（本单唯一代码改动面，`scripts/lib/batch.mjs` 合回全量测试三个协作函数）**：

1. `f_runRoundFullTest`（npm 分支，`test.status !== 0` 且解析不出任何 TAP 用例结果时）：给留痕记录加「测试未执行」标记（如 `noTestOutput: true`），`reason` 扩写为「npm test 退出码 N；无任何用例结果输出，测试未执行」——保留「命令 退出码 N」既有前缀（BUG-20261217-013 登记用例 SC-01 的断言依赖）。判定「没有任何 TAP 用例结果」的口径与定时任务通路一致：输出中没有任何 `ok N -` / `not ok N -` 用例行（含解析不出失败用例、无汇总行的情况）；输出有用例行、只是没有汇总行的轮次不属于「测试未执行」，不加标记。
2. `f_fulltestNotice`（status 为 failed 的常规分支）：记录带「测试未执行」标记时，在「真实失败」后附「（无任何用例结果输出，测试未执行）」。不带标记的失败轮 notice 一字不变；「合回失败未处理」的 unmerged 变体（BUG-20261217-014）不强制改，开发可顺手带上，用例不断言该变体。
3. `f_writeFullTestLog`：支持在日志头追加一行 ATB 注记（如「测试未执行：npm test 退出码 1，输出中没有任何用例结果」）。实现上需要把「解析输出、得出测试未执行」放在写日志之前（解析是纯函数，调换顺序无副作用）。

**明确不采用**：把这类轮次记成 `start-failed`（README 原文给了「例如」的两个方向之一）——`start-failed` 现有语义是「测试进程没拉起来」（spawn 失败、依赖一致性拦截），会改变归档门槛（`--result` 申报要求已完成的 passed/failed 结果）与重试话术；改成它会推翻 BUG-20261217-013 已登记用例 SC-01 / SC-02 的既有预期（failed 状态 + fail 申报归档放行），影响面大、无对应新增验收。选「保持 failed + 加标记与文案」的最小改动。

**配套交接（不在本单代码内，如实写明）**：

- 现场误判要真正根除，需要**重新发布 npm 包并升级本机全局安装的 atb**（当前全局 2.0.1 是 2026-12-15 安装的旧构建）——发布由人工按看板发布流程执行，Agent 不代发；在此之前，即使本单修复合入，用旧全局构建执行的合回全量测试仍会按旧逻辑判定。
- 执行构建一致性校验由 BUG-20261218-013 承接（已登记，accepted）。

**开源选型（REQ-20260909-015）**：本单为留痕文案与标记新增，无自研算法新增，不引入开源库，不创建 licenses.md。

**测试装配（与开发交接）**：

- 红灯用例：`scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs`，两条登记用例（SC-01 → EXPECT-02 的留痕与日志断言、SC-02 → EXPECT-02 / 03 / 04 的 notice 与申报校验断言）。分析轮在未实现标记的当前代码上实跑，SC-01 红在「reason 无『测试未执行』」、SC-02 红在「notice 无『测试未执行』」，基线断言（failed 状态、退出码、真实失败文案、pass 拒绝 / fail 归档）全过——红灯位置正是本单要补的行为。
- 装配与 `dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` 同型：litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git + lite-process）搭 Git 世界，npm test 经 `mgr.t_defineUserCommand` 打桩为 pretest lint 失败形状（退出码 1、ESLint 输出、无任何 TAP 行，且形状刻意不含「测试未执行」字样——日志里出现该字样只能来自 ATB 注记）；业务经 mock agent 走真实 atb CLI（bin 分区入口）。
- 开发验证命令（在条目工作区根执行）：
  - `npm run lint`（ESLint 0 错误 0 警告）
  - `node --test scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs`（本单两条用例转绿）
  - 回归护栏：`node --test scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs`（分析轮实测 16 条全绿——判定、notice 前缀、申报门槛、重跑与补测口径都不得被本单改动破坏）
- 依赖版本：litenvi-node 1.2.0、atb-eslint-plugin 1.2.0（npm 精确版本，清单已声明；条目工作区经 `npm ci` 装配）。

## 风险与边界

- 改动只影响「npm test 非 0 退出且输出无任何 TAP 用例行」的轮次的留痕文字与标记；status 取值、归档门槛、重跑与补测语义、退出码 0 的通过路径、Swift 通路都不变。
- 「测试未执行」的判定口径依赖输出形状（无用例行）：若测试工具以后不用 TAP 形状输出，该口径需要随工具演进重新核对；当前 `node --test` 输出 TAP，口径与定时任务通路一致。
- 本单不解决「旧全局构建执行」本身：未升级全局 atb 前，现场调度仍按旧逻辑判定（这是 BUG-20261218-013 与人工发布升级的范畴），本单文档已如实写明这一限制。
