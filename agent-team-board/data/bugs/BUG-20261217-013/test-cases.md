# 用例 — BUG-20261217-013 全量测试失败被记成通过（npm 分支按 TAP 失败清单判通过、不看退出码）

## 用例统计

- 总数：2 条登记红灯用例（本轮新增），另引用 3 个既有护栏文件作回归面（不随本单登记）。
- 按预期行为分布：
  - EXPECT-01（无 TAP 输出的非 0 退出按失败留痕）：SC-01，1 条。
  - EXPECT-02（失败留痕写「真实失败」、fail 申报可归档）：SC-02，1 条。
  - EXPECT-03（重跑转通过口径不变）：0 条新用例——豁免，见下文与「### EXPECT-03」节。
- 文件与方法：
  - `scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` · `testNoTapNonZeroExitRecordedAsFailed`（SC-01）
  - `scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` · `testFailedTraceNoticeAllowsFailArchive`（SC-02）
- 当前红绿结果（2026-12-17，分析轮在条目工作区实跑）：
  - `npx eslint --max-warnings 0 scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` → 0 错误 0 警告。
  - `node --test scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` → 2 条均为真实断言红灯：SC-01 失败在「status 'passed' !== 'failed'」、SC-02 失败在「notice 写真实通过」，正是本单要修的行为。
  - 回归护栏现状：`node --test` 三个护栏文件（见 EXPECT-03）12 条全绿（未修复代码上的既有口径）。
- 用例影响说明（被改动入口的反查清单）：本单改动点为 `scripts/lib/batch.mjs` `f_runRoundFullTest` 的 npm 分支成败判定（仅「退出码非 0」轮次的结论会变）。反查全部调用该通路的既有测试文件（检索 `loop mergeback` / `fulltest` / `f_runRoundFullTest` 相关用例），逐个核对：

| 测试文件 | 受影响用例 | 是否受影响 | 核查依据 |
| --- | --- | --- | --- |
| `scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` | SC-01～SC-07 | 不受影响 | SC-01/03/05/07 npm test 退出码 0（早退通过分支不动）；SC-02 走启动失败（start-failed）；SC-04/06 首轮输出带 `not ok` 失败清单（无文件位置，重跑不发起、清单非空按失败），两分支判定与本单改动无关，保持原预期 |
| `scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs` | SC-06～SC-08 等 | 不受影响 | 全部以带文件位置的 TAP 失败清单为输入：重跑转通过时 `rerun` 非空且清单清空仍判通过（口径保留）；两轮仍失败时清单非空判失败（不变） |
| `scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs` | SC-03、SC-04 | 不受影响 | SC-03 即 EXPECT-03 的回归护栏（重跑转通过按通过留痕）；SC-04 首轮全过退出码 0 |
| `scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs` | 依赖一致性用例 | 不受影响 | npm test 退出码 0 或走 start-failed 通路，不进入成败判定行 |
| `scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs` | TS 收口链路用例 | 不受影响 | 断言收口命令账本与登记核验，npm test 边界退出码 0 |
| `scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` | 延迟合回用例 | 不受影响 | 断言合回时序与定时器，不触及 npm 成败判定分支 |
| Swift 通路用例（`swift-mode-routing` / `swift-filter` / `swift-stack` 等） | Swift 留痕 | 不受影响 | swift 分支判定 `r.status === 0` 本单不动 |

- 分区与装配：用例放 `bin` 分区（真实入口为 package.json 声明的 atb CLI，经 mock agent 终端边界执行 `atb …`）；helper 链 `scripts/tests/lib/mock-agent.mjs`（spawn atb 经 lite-child_process）、`scripts/tests/lib/atb-git-proxy.mjs`（lite-cmd-git 真 Git 观测）；环境门面 litenvi-node 1.2.0（lite-fs 内存卷 exclude 仓库真实源码、lite-child_process、lite-cmd-os、lite-process），npm test 经 `mgr.t_defineUserCommand` 打桩（业务侧 npm 边界），测试数据用真实 pretest 失败形状（npm 脚本标题行在前、ESLint 错误与汇总在后、无任何 TAP 行）。

## 场景登记

- SCEN-01 pretest lint 失败（无 TAP 输出）的全量测试轮被记成失败并保留日志原文：合回后自动发起的 npm test 退出码非 0、解析不出失败用例时，`fulltestRun.status` 为 failed、reason 点名退出码（对应：EXPECT-01 SC-01）
- SCEN-02 失败轮次的调度话术与申报归档一致：notice 写「真实失败」，`--result fail` 按真实结果归档放行、loop 回空闲（对应：EXPECT-02 SC-02）
- SCEN-03 首轮有 TAP 失败用例、重跑转通过的轮次仍按通过留痕：既有口径不受本单判定收紧影响（对应：EXPECT-03）

## 具体用例

### EXPECT-01 无 TAP 输出的非 0 退出按失败留痕

`npm test` 退出码非 0 时这一轮留痕为失败，包括还没输出 TAP 就失败、解析不出失败用例的情况；验收：status=failed、reason 点名命令与退出码、日志原文保留。

#### 正常流程（按复现步骤回归）

##### SC-01 pretest lint 失败（无 TAP 输出）按失败留痕且日志保留原文

- 对应预期：EXPECT-01（README 预期行为 EXPECT-01 逐字）。
- 前置数据：Git 世界的 npm 看板项目 + 1 条经完整上报的待合回条目；npm test 打桩为退出码 1、输出为 pretest/eslint 标题行 + ESLint 错误清单 + `✖ 1 problem`（无 not ok、无 TAP 汇总行）。
- 真实入口操作：`atb loop mergeback`（ATB 在项目根自动发起恰好一次 npm test）→ `atb loop check --json`。
- 独立观测与预期：外部命令账本里 npm test 恰好一次且 cwd 为项目根；check 的 fulltest.status=failed；fulltest.reason 含「退出码 1」；logPath 在 `runtime/dispatch/` 下且原文含 `✖ 1 problem`。
- 实际文件/方法：`scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` · `testNoTapNonZeroExitRecordedAsFailed`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs",
  "method": "testNoTapNonZeroExitRecordedAsFailed"
}
```

### EXPECT-02 失败留痕写「真实失败」、fail 申报可归档放行

上述情形下 notice 写「真实失败」而不是「真实通过」；`atb loop fulltest --result fail --summary` 与账本一致、可成功归档；归档后合回清单收起、loop 回空闲可开新一轮。

#### 正常流程（按复现步骤回归）

##### SC-02 失败轮次 notice 写真实失败且 fail 申报归档放行

- 对应预期：EXPECT-02（README 预期行为 EXPECT-02 逐字）。
- 前置数据：同 SC-01 的世界装配。
- 真实入口操作：`atb loop mergeback` → 读返回 notice → `atb loop fulltest --result fail --summary "pretest lint 失败，测试未运行（样例）"` → `atb loop check --json`。
- 独立观测与预期：notice 匹配 /真实失败/ 且不匹配 /真实通过/；fulltest 归档命令退出码 0（不再被「与真实结果不一致」拒绝）；归档后 nextAction 不再是 fulltest、notice 提示可开新一轮。
- 实际文件/方法：`scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` · `testFailedTraceNoticeAllowsFailArchive`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs",
  "method": "testFailedTraceNoticeAllowsFailArchive"
}
```

### EXPECT-03 重跑转通过口径不变（回归护栏引用既有用例）

首轮解析出 TAP 失败用例、失败用例重跑后全部转通过的，整轮仍按通过留痕。这是 REQ-20261214-007 / REQ-20261215-001 已确认并登记过的既有行为，护栏用例已存在于既有条目，本单不重复登记：

豁免专用用例：重跑转通过按通过留痕已有登记护栏——`scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs` SC-06（`testDevRerunPassLeavesPassedTrace`，断言 rerun 后 status=passed 且带重跑留痕）与 `scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs` SC-03（`testDevRerunPassFilesBug`，基线断言 status=passed、rounds=1、转通过名单一条）；两用例的输入均为「带文件位置的 TAP 失败清单 + 重跑全过」，正是本单判定改动必须保持通过的回归面，开发轮随本单一并复跑（分析轮实测 12 条全绿）。

## 未覆盖范围

- UC-01 「无 TAP 输出」的其他变体形状（输出被截断、有 TAP 汇总行但无 not ok 行等）不单列用例：这些形状与本单登记用例命中同一判定行（退出码非 0 且失败清单为空 → 失败），形状差异不改变结论；定时任务通路对截断形态已有专门处理（BUG-20261201-003），不在本单改动面。（结论：不处理——同一判定行已由 EXPECT-01 用例覆盖，变体形状不改变成败结论，另立单无验证增量）
- UC-02 Swift 分支与显式重跑（`--rerun` / `f_rerunSwiftMethods`）路径不写新用例：Swift 留痕在 REQ-20261215-002 已改为按真实退出码，本单不动该分支，护栏由既有 Swift 用例（swift-mode-routing / swift-filter 等）覆盖。（结论：不处理——Swift 通路不在本单改动面，已有 REQ-20261215-002 登记用例与 Swift 系列护栏覆盖）
