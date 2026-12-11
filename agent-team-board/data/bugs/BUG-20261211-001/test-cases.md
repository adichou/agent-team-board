# BUG-20261211-001 用例清单

本单验证一件事：定时测试的完整输出超过保存上限（120 000 字符）被截断时，通过 / 失败计数仍要从完整输出的 TAP 汇总行解析出真实数字，而保存的输出照旧截断、截断说明照旧保留、失败明细与慢用例解析照旧不受影响。实现侧尚未修复（`scripts/lib/cron-tasks.mjs` 约 1645–1646 行仍从截断后的 `outputText` 匹配汇总行），因此本轮登记的计数断言当前为红灯，是开发输入。

## 用例统计

- 总数：2 个可执行测试方法（均为既有用例按本单规格修订，文件 `scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs`），拆成 4 个用例说明块覆盖 4 项预期行为；SC-01 与 SC-03 同方法、SC-02 与 SC-04 同方法（同一测试从两个预期维度复核，统计时方法只计一次）。
- 预期行为与用例映射：
  - EXPECT-01（截断时计数仍准确）：SC-01（截断 · 全通过，40/0）、SC-02（截断 · 有失败，0/2）——本轮红灯。
  - EXPECT-02（未截断时口径不变）：豁免专用用例（护栏验证，见下）。
  - EXPECT-03（保存仍截断并带说明）：SC-03——本轮红灯（与 SC-01 同方法）。
  - EXPECT-04（失败明细与慢用例不受影响）：SC-04——本轮红灯（与 SC-02 同方法）；慢用例名单部分见「未覆盖范围」。
- 装配方式（两个方法共用）：真实看板页面 + 生产前后端（`litenvi-node` lite 链）；npm 用户命令经 `litenvi-node/lite-cmd-mgr.mjs` 替身返回超过 120 000 字符的受控 TAP（命令边界，不替换解析、归属、提 Bug 编排）；重跑截获 `node --test` 进程；时钟用 `litenvi-node/lite-timer.mjs` 遮蔽注入 + `ATB_CRON_TICK_MS=100` 加速到期。独立观测面：运行账本 `agent-team-board/runtime/cron/runs.json`、自动 Bug 目录与状态文件、全局面板「定时测试结果」卡片。
- 本轮红灯预期：`node --test scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs` → SC-TR-01、SC-TR-02 红（计数断言失败：账本实际 null），SC-TR-03 绿（lint 段失败路径，不在本单改动面）。已实际运行确认（2026-12-11，工作区 `BUG-20261211-001`）。
- lint：`npx eslint scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs` → 0 错误 0 警告（已实际运行确认）。
- 未覆盖范围：
  - 真实 npm 进程产生超过 12 万字符输出的内存与格式差异：用例经 npm 命令替身构造等价 TAP（与 BUG-20261201-003 用例同口径），解析与判定逻辑是真实生产代码。
  - 慢用例名单在截断场景的专项断言：样例填充行不含用例耗时数据，且慢用例解析（`f_parseCaseDurations(countSource)`）不在本单改动面（修复只改 pass/fail 两处匹配的输入源），既有 REQ-20261203-003 用例已覆盖慢用例口径，本单不重复登记。
  - 「输出恰好等于 120 000 字符」的临界样本未单独构造：截断判定是 `rawOutput.length > OUTPUT_MAX_CHARS`，等值时落在未截断分支，行为由 EXPECT-02 既有用例族覆盖。

## 用例影响（本轮修订）

本单规格改变了「输出截断 ⇒ 计数记 null / 界面不显示计数」的旧口径（BUG-20261201-003 时代确立）：完整输出里有 TAP 汇总行时，计数必须解析出真实值。受影响的既有用例逐项如下，均已直接修订；依据是 README 的 EXPECT-01/03/04 与 design.md 的归因（BUG-20261201-008 修复 e24a2550 曾把两处匹配改到 `countSource`，REQ-20261203-003 提交 f4de343d 重构时回退成 `outputText`，回归引入本单缺陷）。BUG-20261201-003 条目文档中这两例的文字仍是旧口径，待该条目自身维护流程同步，不在本单改动范围。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-TR-01 输出截断且有失败用例时如实报告测试失败 | scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs `testTruncatedOutputWithFailures` | 旧口径「汇总行被截掉 ⇒ `test.pass`/`test.fail` 记 null、界面 `.cron-counts` 不显示」→ 新口径「计数取完整输出汇总（0/2），界面显示『0 通过 / 2 失败』」（README EXPECT-01/04） | `test.pass`/`test.fail` 断言 null → deepEqual [0,2]；界面断言 `.cron-counts` toHaveCount(0) → toContainText『0 通过 / 2 失败』；其余断言（lint 通过、失败明细、重跑两轮、提 Bug、摘要截断说明）不变 | 修订：旧断言与本单规格直接冲突（修复后必红），按规格同步；不改断言意图——「不得臆造计数」意图保留，仅数值口径从「未知」改为「真实值」 | `node --test scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs` |
| SC-TR-02 输出截断但全部通过时仍说明已截断 | 同文件 `testTruncatedOutputAllPass` | 旧口径同上 → 新口径「计数取完整输出汇总（40/0）、界面显示『40 通过 / 0 失败』；保存输出仍截断为 120 000 字符」（README EXPECT-01/03） | 新增计数 deepEqual [40,0] 与 `test.output.length === 120_000` 断言；界面断言 `.cron-counts` toHaveCount(0) → toContainText『40 通过 / 0 失败』；摘要截断说明、不提 Bug 等断言不变 | 修订：同上；新增的保存截断断言用于落实 EXPECT-03（解析改用完整输出不得反过来改变保存口径） | 同上 |
| SC-TR-03 输出截断且看不到用例结果时说明无法判断 | 同文件 `testTruncatedOutputNoCaseResults` | 无变化（lint 段失败路径：测试未运行，不涉计数） | 无 | 保留不动；已运行确认保持绿 | 同上 |

护栏核查（不登记）：未截断场景的计数口径由既有用例族覆盖——`cron-run-trigger-req-20261030-001.test.mjs`（`run.test.pass===3`）、`cron-run-failure-req-20261030-001.test.mjs`（`pass===1`/`fail===2`）、`cron-run-now-req-20261130-004.test.mjs`（`pass===3`）、`cron-rerun-paths-bug-20261204-006.test.mjs` / `cron-rerun-timeout-bug-20261204-006.test.mjs`（首轮计数保持原值）；截断场景失败归属由 `cron-failure-attribution-bug-20261201-008.test.mjs` SC-B8-11 覆盖（不断言计数，不受影响）。修复若误伤未截断路径，上述既有用例会红。

## 具体用例

### EXPECT-01 输出超过保存上限时，通过数与失败数仍准确

规格文字：定时任务触发的全量测试已完成，完整输出超过 120 000 字符被截断，完整输出末尾有 TAP 汇总行；通过数与失败数从完整输出的 TAP 汇总行解析——全绿运行账本 `test.pass` / `test.fail` 等于汇总行数字，界面显示真实数字，不再是 0/0 或空；有失败用例的运行同样按完整输出解析计数，与失败明细并存、互不覆盖。

#### 正常流程

##### SC-01 输出截断且全部通过时计数显示真实数字

- 对应：EXPECT-01（同时复核 EXPECT-03 的保存截断与说明，见 SC-03）。
- 前置数据：空看板，触发前无运行记录、无 Bug。
- 输入与入口操作：npm 替身 lint 段即时通过；`test:coverage` 段退出码 0、输出 = 40 条 `ok` 用例行 + 超限填充 + 汇总行 `# tests 40 / # pass 40 / # fail 0`（`f_longOutput` 保证完整输出超限且保存范围内没有汇总行）；经 `POST /api/cron-tasks` 创建每分钟任务，`lite-timer` 推进 61 秒触发。
- 预期与观测：账本 `status=ok`、`exitCode=0`、`lint.ok=true`、`test.ran=true`、`[test.pass, test.fail] = [40, 0]`（独立事实：`runtime/cron/runs.json` 里与 TAP 汇总行逐字一致，不因截断落空成 null）；不提 Bug；全局面板「定时测试结果」卡片摘要含「输出过长…截断」、无 lint 失败提示、`.cron-counts` 显示「40 通过 / 0 失败」。
- 当前红灯原因：实现从截断后的 `outputText` 匹配汇总行，计数为 null、界面不显示计数行。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs",
  "method": "testTruncatedOutputAllPass"
}
```

##### SC-02 输出截断且有失败用例时计数与失败明细并存

- 对应：EXPECT-01（同时复核 EXPECT-04 的失败明细与提 Bug，见 SC-04）。
- 前置数据：种子已计划条目 REQ-20261101-003（用于确认归属逻辑照常工作）；触发前无 Bug。
- 输入与入口操作：npm 替身退出码 1、输出 = 两条 `not ok`（`orphan-case.test.mjs`，无法归属）+ 超限填充 + 汇总行 `# tests 2 / # pass 0 / # fail 2`；重跑替身两轮仍失败；创建任务并推进时钟触发。
- 预期与观测：账本 `status=failed`、`lint.ok=true`、`test.ran=true`、`[test.pass, test.fail] = [0, 2]`（计数来自完整输出汇总行）；`failures` 两条明细（各重跑 2 轮、取最后一次重跑错误信息）与计数并存、互不覆盖；摘要匹配「输出过长…截断」与「保留 2 条失败用例」，不写「lint 失败」「测试未运行」；自动提 1 条测试失败 Bug 且账本 `bugIds` 关联；界面卡片显示「0 通过 / 2 失败」并列出两条保留失败。
- 当前红灯原因：实现计数为 null、界面不显示计数行。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs",
  "method": "testTruncatedOutputWithFailures"
}
```

### EXPECT-02 输出不超过保存上限时，计数口径不变

规格文字：完整输出不超过 120 000 字符（含汇总行）时，通过数、失败数与改动前一致——仍取 TAP 汇总行，修复不得改变未截断场景的任何计数、摘要与界面表现。

豁免专用用例：护栏验证（该场景行为不应因本单改变，不存在「本单新行为」可红灯）；未截断路径的计数断言由既有用例族真实覆盖——`cron-run-trigger-req-20261030-001.test.mjs`、`cron-run-failure-req-20261030-001.test.mjs`、`cron-run-now-req-20261130-004.test.mjs`、`cron-rerun-paths-bug-20261204-006.test.mjs` / `cron-rerun-timeout-bug-20261204-006.test.mjs`（断言见上方「护栏核查」），修复若误伤未截断路径这些既有用例会红；另「完整输出也无汇总行 ⇒ 计数如实记 null、界面不冒充 0」的既有护栏（BUG-20261201-003 / `countsUnknown`）同样不在本单改动面，保持现状。

### EXPECT-03 保存与展示的输出仍按上限截断，并保留截断说明

规格文字：完整输出超限时，保存的输出（账本 `test.output`）仍截断在 120 000 字符，不因解析改用完整输出而变长；运行摘要与界面继续带「输出过长已截断」说明；「完整输出无汇总行 ⇒ 计数记未知、不冒充 0」的既有护栏保留。

#### 正常流程

##### SC-03 截断场景下保存输出仍为 12 万字符且摘要带截断说明

- 对应：EXPECT-03（与 SC-01 同一测试方法，统计只计一次；本块从保存口径维度复核）。
- 前置数据 / 输入与入口操作：同 SC-01。
- 预期与观测：`test.output.length === 120_000`（保存截断不变，独立于计数解析来源）；摘要匹配「输出过长…截断」；界面摘要含截断说明。
- 当前红灯原因：与 SC-01 同一方法，在计数断言处先失败（红灯来自同一断言链）。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs",
  "method": "testTruncatedOutputAllPass"
}
```

### EXPECT-04 失败用例明细与慢用例解析不受影响

规格文字：输出超限且完整输出里有失败块 / 用例耗时数据时，失败用例明细、失败归属、失败重跑、自动提 Bug、分支覆盖率、慢用例名单照旧基于完整输出解析，行为与改动前一致（BUG-20261201-008 既有口径）。慢用例名单部分豁免（见统计「未覆盖范围」：解析路径不在本单改动面，样例填充亦不含耗时数据，既有 REQ-20261203-003 用例已覆盖）。

#### 正常流程

##### SC-04 截断且有失败时失败明细、重跑与提 Bug 保持既有行为

- 对应：EXPECT-04（与 SC-02 同一测试方法，统计只计一次；本块从失败明细维度复核）。
- 前置数据 / 输入与入口操作：同 SC-02。
- 预期与观测：两条失败用例逐条进入明细（名称 / 未排除 / 各重跑 2 轮）、保留最后一次重跑错误信息、`rerun.rounds=2`；自动 Bug 恰 1 条、状态 submitted、标题引用失败用例名、正文含第二条用例名且不含「测试未运行」；保存输出仍按上限截断（同断言链内 `output` 长度与明细断言并存）。
- 当前红灯原因：与 SC-02 同一方法，在计数断言处先失败。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs",
  "method": "testTruncatedOutputWithFailures"
}
```
